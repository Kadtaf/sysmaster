import asyncio
import hmac
import json
import logging
from contextlib import asynccontextmanager
from typing import get_args

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse

from app.config import Settings, deduction_tool, docs_index, kb_index, profile_store, settings
from app.diagnostic.extract import extract
from app.diagnostic.screenshot import InvalidImageError, describe
from app.labs import generate as generate_lab
from app.llm.claude import ClaudeLlm
from app.llm.fake import FakeLlm
from app.llm.port import Llm
from app.llm.redacting import RedactingLlm
from app.orchestrator import Tools, ask, ask_stream
from app.quiz import generate as generate_quiz
from app.rag.kb_index import KbEntry
from app.rag.retriever import CompositeRetriever, CoreApiRetriever, OfficialDocsRetriever, Retriever, SemanticKbRetriever
from app.schemas import (
    AskRequest,
    AskResponse,
    ExtractRequest,
    ExtractResponse,
    LabRequest,
    LabResponse,
    Platform,
    QuizRequest,
    QuizResponse,
    ScreenshotRequest,
    ScreenshotResponse,
)
from app.tracing import TracingLlm, setup_tracing

logging.basicConfig(level=logging.INFO, format='{"level":"%(levelname)s","logger":"%(name)s","message":"%(message)s"}')
log = logging.getLogger("sysmaster.ai")


# Avant la création de l'application : FastAPI lit le fournisseur de traces global.
tracer_provider = setup_tracing()


async def sync_kb_index(cfg: Settings) -> None:
    """Aligne l'index sémantique des fiches sur l'API cœur, puis recommence à intervalle régulier.
    Une fiche publiée entre deux passages est déjà trouvée par la recherche par mots."""
    index = kb_index()
    source = CoreApiRetriever(cfg.core_api_url)
    while True:
        try:
            commands = await source.published(get_args(Platform))
            # Fiches traduites : indexées aussi en anglais (l'API sert le français si pas encore traduite).
            english = [c for c in await source.in_language("en").published(get_args(Platform)) if c.get("contentLocale") == "en"]
            report = await index.sync(KbEntry.from_command(c) for c in [*commands, *english])
            log.info("index des fiches : %d recalculées, %d inchangées, %d retirées", report.indexed, report.unchanged, report.removed)
        except Exception as err:  # noqa: BLE001 — on réessaiera au prochain passage
            log.warning("synchronisation de l'index des fiches impossible (%s)", type(err).__name__)
        await asyncio.sleep(cfg.kb_sync_seconds)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Charge le modèle de plongement au démarrage plutôt qu'à la première question (plusieurs secondes).
    if docs_index() is not None:
        log.info("index de documentation officielle activé (%s)", settings().qdrant_collection)
    if tracer_provider is not None:
        log.info("traces OpenTelemetry activées")
    sync = asyncio.create_task(sync_kb_index(settings())) if kb_index() is not None else None
    yield
    if sync is not None:
        sync.cancel()
    if tracer_provider is not None:
        # Envoie les derniers spans au collecteur avant l'arrêt.
        tracer_provider.shutdown()


app = FastAPI(
    title="SysMaster AI",
    version="0.1.0",
    docs_url="/docs",
    lifespan=lifespan,
    # Traces seulement : les métriques passent par Prometheus côté API, et les journaux d'exceptions
    # de FastAPI peuvent contenir les valeurs reçues (questions des apprenants).
    telemetry={"metrics": False, "logs": False, "exclude": lambda scope: scope.get("path") == "/health"},
)


def get_llm(cfg: Settings = Depends(settings)) -> Llm:
    # Le masquage s'applique aussi au modèle factice : les tests voient ce que verrait Claude.
    if cfg.ai_llm == "claude":
        return TracingLlm(RedactingLlm(ClaudeLlm(cfg.ai_model, cfg.ai_effort, cfg.ai_max_tokens)))
    return TracingLlm(RedactingLlm(FakeLlm()))


def get_tiered_llms(cfg: Settings = Depends(settings)) -> dict[str, Llm]:
    """Modèles des gammes « small » et « large » quand ils diffèrent du modèle par défaut."""
    if cfg.ai_llm != "claude":
        return {}
    tiers = {"small": cfg.ai_model_small, "large": cfg.ai_model_large}
    return {
        tier: TracingLlm(RedactingLlm(ClaudeLlm(model, cfg.ai_effort, cfg.ai_max_tokens)))
        for tier, model in tiers.items()
        if model and model != cfg.ai_model
    }


def get_retriever(cfg: Settings = Depends(settings)) -> Retriever:
    core = CoreApiRetriever(cfg.core_api_url)
    kb = kb_index()
    fiches: Retriever = SemanticKbRetriever(core, kb) if kb is not None else core
    # Chaque source est ouverte par un outil de profil (back-office) : kb.search, rag.search.
    parts: list[tuple[Retriever, int, str | None]] = [(fiches, cfg.rag_kb_documents, "kb.search")]
    index = docs_index()
    if index is not None:
        parts.append((OfficialDocsRetriever(index), cfg.rag_official_documents, "rag.search"))
    return CompositeRetriever(parts)


async def get_profiles() -> dict[str, str]:
    return await profile_store().get()


def get_rewriter(cfg: Settings = Depends(settings)) -> Llm | None:
    """Modèle qui réécrit la question avant la recherche (AI_QUERY_REWRITE) : la petite gamme s'il y en a une."""
    if cfg.ai_llm != "claude" or not cfg.ai_query_rewrite:
        return None
    return TracingLlm(RedactingLlm(ClaudeLlm(cfg.ai_model_small or cfg.ai_model, cfg.ai_effort, cfg.ai_max_tokens)))


async def get_tools(llms: dict[str, Llm] = Depends(get_tiered_llms), rewriter: Llm | None = Depends(get_rewriter)) -> Tools:
    return Tools(settings=await profile_store().get_settings(), deduction=deduction_tool(), llms=llms, rewriter=rewriter)


def require_token(x_ai_token: str = Header(default=""), cfg: Settings = Depends(settings)) -> None:
    """Le service n'est appelé que par l'API cœur, qui authentifie l'utilisateur et applique les quotas."""
    if not hmac.compare_digest(x_ai_token, cfg.ai_service_token):
        raise HTTPException(status_code=401, detail="Jeton de service invalide")


@app.get("/health")
def health(cfg: Settings = Depends(settings)) -> dict:
    return {
        "status": "ok",
        "llm": cfg.ai_llm,
        "model": cfg.ai_model if cfg.ai_llm == "claude" else "fake",
        "officialDocs": "qdrant" if cfg.qdrant_url else "disabled",
    }


@app.post("/v1/ask", response_model=AskResponse, response_model_by_alias=True, dependencies=[Depends(require_token)])
async def ask_endpoint(
    req: AskRequest,
    llm: Llm = Depends(get_llm),
    retriever: Retriever = Depends(get_retriever),
    profiles: dict[str, str] = Depends(get_profiles),
    tools: Tools = Depends(get_tools),
) -> AskResponse:
    res = await ask(req, llm, retriever, profiles, tools)
    log.info(
        "ask agent=%s domain=%s outcome=%s latency_ms=%s sources=%s",
        res.agent,
        res.domain,
        res.outcome,
        res.latency_ms,
        len(res.answer.sources),
    )
    return res


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.post("/v1/ask/stream", dependencies=[Depends(require_token)])
async def ask_stream_endpoint(
    req: AskRequest,
    llm: Llm = Depends(get_llm),
    retriever: Retriever = Depends(get_retriever),
    profiles: dict[str, str] = Depends(get_profiles),
    tools: Tools = Depends(get_tools),
) -> StreamingResponse:
    """Server-Sent Events : meta, delta…, puis answer (même contenu que /v1/ask) ou error."""

    async def events():
        try:
            async for event, data in ask_stream(req, llm, retriever, profiles, tools):
                if event == "answer":
                    log.info(
                        "ask(stream) agent=%s domain=%s outcome=%s latency_ms=%s",
                        data["agent"],
                        data["domain"],
                        data["outcome"],
                        data["latencyMs"],
                    )
                yield sse(event, data)
        except Exception as err:  # l'en-tête 200 est déjà parti : l'erreur voyage dans le flux
            log.exception("ask(stream) interrompu")
            yield sse("error", {"message": f"{type(err).__name__}"})

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/v1/diagnostic/extract", response_model=ExtractResponse, response_model_by_alias=True, dependencies=[Depends(require_token)])
async def extract_endpoint(req: ExtractRequest, llm: Llm = Depends(get_llm)) -> ExtractResponse:
    res = await extract(req, llm)
    log.info(
        "extract symptoms=%s findings=%s dropped=%s latency_ms=%s", len(res.symptoms), len(res.log_findings), len(res.notes), res.latency_ms
    )
    return res


@app.post(
    "/v1/diagnostic/screenshot", response_model=ScreenshotResponse, response_model_by_alias=True, dependencies=[Depends(require_token)]
)
async def screenshot_endpoint(req: ScreenshotRequest, llm: Llm = Depends(get_llm)) -> ScreenshotResponse:
    try:
        res = await describe(req, llm)
    except InvalidImageError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # Ni l'image ni le texte lu : seulement des tailles et des compteurs.
    log.info(
        "screenshot chars=%s masked=%s latency_ms=%s outcome=%s",
        len(res.visible_text),
        sum(res.masked.values()),
        res.latency_ms,
        res.outcome,
    )
    return res


@app.post("/v1/quiz/generate", response_model=QuizResponse, response_model_by_alias=True, dependencies=[Depends(require_token)])
async def quiz_endpoint(req: QuizRequest, llm: Llm = Depends(get_llm)) -> QuizResponse:
    res = await generate_quiz(req, llm)
    log.info("quiz questions=%s dropped=%s latency_ms=%s outcome=%s", len(res.questions), len(res.notes), res.latency_ms, res.outcome)
    return res


@app.post("/v1/labs/generate", response_model=LabResponse, response_model_by_alias=True, dependencies=[Depends(require_token)])
async def lab_endpoint(req: LabRequest, llm: Llm = Depends(get_llm)) -> LabResponse:
    res = await generate_lab(req, llm)
    log.info(
        "lab ok=%s notes=%s repair=%s latency_ms=%s outcome=%s",
        res.lab is not None,
        len(res.notes),
        bool(req.previous),
        res.latency_ms,
        res.outcome,
    )
    return res
