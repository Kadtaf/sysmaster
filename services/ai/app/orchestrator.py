"""Chaîne d'une question : routage → contexte → modèle → garde-fous."""

import time
from collections.abc import AsyncIterator, Callable, Mapping
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.agents.profiles import Plan, ProfileSettings, plan, system_prompt
from app.agents.router import route
from app.guardrails.output import enforce
from app.llm.port import Llm, LlmResult
from app.rag.retriever import CompositeRetriever, Document, Retriever
from app.rag.rewrite import rewrite, search_all
from app.schemas import Answer, AskRequest, AskResponse, Usage

KIND_LABEL = {"kb_command": "Fiche SysMaster", "official_doc": "Documentation officielle"}
LEVELS = {"beginner": "débutant", "intermediate": "intermédiaire", "advanced": "avancé"}

REFUSED = {
    "fr": Answer(
        summary="Je ne peux pas répondre à cette demande.",
        explanation="Elle a été déclinée par les règles de sécurité du modèle. Reformulez-la en expliquant votre objectif.",
        steps=[],
        sources=[],
        check_questions=[],
        verified=False,
        out_of_scope=False,
    ),
    "en": Answer(
        summary="I cannot answer this request.",
        explanation="It was declined by the model’s safety rules. Rephrase it and explain what you are trying to do.",
        steps=[],
        sources=[],
        check_questions=[],
        verified=False,
        out_of_scope=False,
    ),
}


class Deduction(Protocol):
    async def context(self, question: str, platform: str | None, language: str = "fr") -> str | None: ...


@dataclass
class Tools:
    """Ce que les profils peuvent ouvrir pour une question : réglages publiés, moteur de diagnostic,
    modèles par gamme (absente : le modèle par défaut), et le modèle qui réécrit la question avant la
    recherche (absent : la question est cherchée telle quelle)."""

    settings: Mapping[str, ProfileSettings] = field(default_factory=dict)
    deduction: Deduction | None = None
    llms: Mapping[str, Llm] = field(default_factory=dict)
    rewriter: Llm | None = None
    # Évaluations : reçoit les documents exactement fournis au modèle (le juge doit voir le même contexte).
    observe: Callable[[list[Document]], None] | None = None


@dataclass
class Prepared:
    route: Any
    plan: Plan
    documents: list[Document]
    engine: str | None
    llm: Llm | None
    usage: Usage = field(default_factory=Usage)


def build_user_message(req: AskRequest, documents: list[Document], engine: str | None = None) -> str:
    """Ordre stable : contexte, historique, puis la question (seule partie qui change toujours)."""
    parts = ["<documents>"]
    parts += [f"[{d.ref}] {KIND_LABEL[d.kind]} — {d.title}\n{d.text}" for d in documents] or ["(aucun document trouvé)"]
    parts.append("</documents>")
    if req.history:
        parts.append("<historique>")
        parts += [f"Question : {t.question}\nRéponse résumée : {t.summary}" for t in req.history]
        parts.append("</historique>")
    if engine:
        parts.append(f"<moteur_diagnostic>\n{engine}\n</moteur_diagnostic>")
    platform = f", plateforme : {req.platform}" if req.platform else ""
    parts.append(f"Niveau de l'apprenant : {LEVELS[req.level]}{platform}.")
    parts.append(f"<question>\n{req.question}\n</question>")
    return "\n\n".join(parts)


STREAMED_FIELDS = ("summary", "explanation")

# Filtre RAG du profil de domaine : quand l'apprenant n'a pas choisi de plateforme mais que sa question
# la nomme (« ma machine Linux »), on cherche d'abord dans les fiches de cette plateforme. Seuls Windows
# et Linux : le domaine « docker » couvre aussi Kubernetes, et « réseau » toutes les plateformes.
DOMAIN_PLATFORM = {"linux": "linux", "windows": "windows"}


async def retrieve(
    retriever: Retriever, question: str, platform: str | None, domain: str | None, queries: list[str] | None = None
) -> list[Document]:
    """Recherche de contexte. La plateforme choisie par l'apprenant prime ; à défaut, celle du domaine
    détecté, avec repli sur toutes les plateformes si elle ne donne rien (le routeur peut se tromper).
    Les requêtes issues de la réécriture s'ajoutent à la question (fusion RRF)."""
    preferred = DOMAIN_PLATFORM.get(domain or "") if not platform else None
    if preferred:
        documents = await search_all(lambda q: retriever.search(q, preferred), question, queries or [])
        if documents:
            return documents
    return await search_all(lambda q: retriever.search(q, platform), question, queries or [])


def add_usage(a: Usage, b: Usage) -> Usage:
    return Usage(**{k: getattr(a, k) + getattr(b, k) for k in Usage.model_fields})


async def prepare(req: AskRequest, retriever: Retriever, tools: Tools | None) -> Prepared:
    """Routage, plan du profil, contexte autorisé (sources, moteur) et modèle de la gamme."""
    tools = tools or Tools()
    r = route(req.question, req.platform)
    p: Plan = plan(r.agent, r.domain, tools.settings)
    if isinstance(retriever, CompositeRetriever):
        retriever = retriever.restricted(p.tools, p.doc_sources).in_language(req.language)
    queries, usage = await rewrite(tools.rewriter, req.question) if tools.rewriter else ([], Usage())
    documents = await retrieve(retriever, req.question, req.platform, r.domain, queries)
    if tools.observe is not None:
        tools.observe(documents)
    engine = None
    if "deduction.rank" in p.tools and tools.deduction is not None:
        engine = await tools.deduction.context(req.question, req.platform, req.language)
    return Prepared(r, p, documents, engine, tools.llms.get(p.model_tier), usage)


def _response(prep: Prepared, result: LlmResult, started: float, language: str = "fr") -> AskResponse:
    r, documents = prep.route, prep.documents
    answer = enforce(result.draft, documents, language) if result.draft else REFUSED.get(language, REFUSED["fr"])
    return AskResponse(
        answer=answer,
        agent=r.agent,
        domain=r.domain,
        model=result.model,
        # Le coût de la réécriture compte dans celui de la question (quotas, tableau de bord).
        usage=add_usage(result.usage, prep.usage),
        latency_ms=int((time.monotonic() - started) * 1000),
        outcome=result.outcome,
    )


async def ask(
    req: AskRequest, llm: Llm, retriever: Retriever, profiles: Mapping[str, str] | None = None, tools: Tools | None = None
) -> AskResponse:
    started = time.monotonic()
    prep = await prepare(req, retriever, tools)
    r = prep.route
    result = await (prep.llm or llm).answer(
        system_prompt(r.agent, r.domain, profiles, req.language), build_user_message(req, prep.documents, prep.engine)
    )
    return _response(prep, result, started, req.language)


async def ask_stream(
    req: AskRequest, llm: Llm, retriever: Retriever, profiles: Mapping[str, str] | None = None, tools: Tools | None = None
) -> AsyncIterator[tuple[str, dict[str, Any]]]:
    """Même chaîne que ask(), en événements :

    - « meta » : agent, domaine et documents consultés, dès qu'ils sont connus ;
    - « delta » : morceaux du résumé et de l'explication pendant la génération (texte seul, sans commande) ;
    - « answer » : la réponse complète, une fois passée par les garde-fous.

    Les étapes et leurs commandes ne sont jamais envoyées en avance : elles n'existent pour l'utilisateur
    qu'après validation (risque relevé, masquage, citations vérifiées).
    """
    started = time.monotonic()
    prep = await prepare(req, retriever, tools)
    r, documents = prep.route, prep.documents
    yield (
        "meta",
        {"agent": r.agent, "domain": r.domain, "consulted": [{"ref": d.ref, "title": d.title, "kind": d.kind} for d in documents]},
    )
    sent = dict.fromkeys(STREAMED_FIELDS, "")
    result: LlmResult | None = None
    async for item in (prep.llm or llm).answer_stream(
        system_prompt(r.agent, r.domain, profiles, req.language), build_user_message(req, documents, prep.engine)
    ):
        if isinstance(item, LlmResult):
            result = item
            break
        for name in STREAMED_FIELDS:
            value = item.get(name)
            # Le texte partiel ne fait que s'allonger ; on n'envoie que la suite.
            if isinstance(value, str) and len(value) > len(sent[name]) and value.startswith(sent[name]):
                yield "delta", {"field": name, "text": value[len(sent[name]) :]}
                sent[name] = value
    if result is None:
        raise RuntimeError("flux du modèle interrompu sans réponse finale")
    yield "answer", _response(prep, result, started, req.language).model_dump(by_alias=True)
