import json

import httpx
import respx

from app.agents.deduction import DeductionTool, render
from app.agents.profiles import ProfileSettings, plan
from app.agents.store import ProfileStore
from app.llm.fake import FakeLlm
from app.orchestrator import Tools, ask
from app.rag.retriever import CompositeRetriever, Document
from app.schemas import AskRequest

ENGINE = {
    "symptoms": ["Le PC redémarre seul"],
    "confidence": 0.62,
    "hypotheses": [
        {
            "label": "Surchauffe",
            "probability": 0.71,
            "explanation": "Le processeur se protège en coupant tout.",
            "reasoning": ["« redémarre en jeu » : attendu si surchauffe (0,8)"],
            "actionPlan": [{"step": "Mesurer la température", "why": "…", "risk": "none"}],
        }
    ],
}


def test_plan_union_des_outils_et_gamme_la_plus_haute() -> None:
    p = plan("diagnostician", "windows")
    assert p.tools == {"kb.search", "rag.search", "deduction.rank"}
    assert p.doc_sources == ("microsoft-learn-windows-commands",) and p.model_tier == "large"
    assert plan("tutor", None) == plan("tutor", None, {})
    published = {
        "tutor": ProfileSettings(frozenset({"kb.search"}), model_tier="small"),
        "linux_expert": ProfileSettings(frozenset(), ("ubuntu-server",), "standard"),  # sans outil : ceux d'origine
    }
    p = plan("tutor", "linux", published)
    assert p.tools == {"kb.search", "rag.search"} and p.model_tier == "standard" and p.doc_sources == ("ubuntu-server",)
    assert plan("tutor", None, published).tools == {"kb.search"}


@respx.mock
async def test_reglages_publies_lus_et_nettoyes() -> None:
    respx.get("http://core/api/v1/ai/profiles").mock(
        return_value=httpx.Response(
            200,
            json=[
                {
                    "code": "tutor",
                    "systemPrompt": "Mission : tuteur, version publiée.",
                    "version": 2,
                    "tools": ["kb.search", "quiz.generate"],
                    "docSources": [],
                    "modelTier": "géante",
                },
                {"code": "linux_expert", "systemPrompt": "Domaine : Linux, publié.", "version": 1},
            ],
        )
    )
    settings = await ProfileStore("http://core/api/v1", "s").get_settings()
    assert settings["tutor"] == ProfileSettings(frozenset({"kb.search"}), (), "standard")
    assert settings["linux_expert"] == ProfileSettings()


def test_rendu_du_moteur() -> None:
    text = render(ENGINE)
    assert text is not None
    assert "1. Surchauffe (71 %)" in text and "Confiance du moteur : 62 %" in text and "Mesurer la température (aucun risque)" in text
    assert render({"symptoms": [], "confidence": 0, "hypotheses": []}) is None


@respx.mock
async def test_outil_deduction_jeton_et_panne() -> None:
    route = respx.post("http://core/api/v1/ai/deduction").mock(return_value=httpx.Response(200, json=ENGINE))
    tool = DeductionTool("http://core/api/v1/", "secret")
    assert "Surchauffe" in (await tool.context("Mon PC redémarre seul en jeu", "windows") or "")
    sent = route.calls[0].request
    assert sent.headers["x-ai-token"] == "secret"
    assert json.loads(sent.content)["language"] == "fr"
    route.mock(side_effect=httpx.ConnectError("refusé"))
    assert await tool.context("Mon PC redémarre seul", None) is None


class Engine:
    def __init__(self):
        self.calls = 0

    async def context(self, question, platform, language="fr"):
        self.calls += 1
        return render(ENGINE)


class Recorder(FakeLlm):
    def __init__(self, name: str):
        self.name = name
        self.users: list[str] = []

    async def answer(self, system, user):
        self.users.append(user)
        return await super().answer(system, user)


class Fiches:
    async def search(self, question, platform, limit=4):
        return [Document(ref=1, kind="kb_command", title="Fiche", url="/commandes/x", slug="x", text="…")]


async def test_le_diagnosticien_recoit_le_moteur_et_son_modele() -> None:
    engine, default, large = Engine(), Recorder("standard"), Recorder("large")
    retriever = CompositeRetriever([(Fiches(), 3, "kb.search")])
    await ask(
        AskRequest(question="Mon PC Windows redémarre seul, il y a une panne"),
        default,
        retriever,
        tools=Tools(deduction=engine, llms={"large": large}),
    )
    assert engine.calls == 1 and not default.users
    [user] = large.users
    assert "<moteur_diagnostic>" in user and user.index("<moteur_diagnostic>") < user.index("<question>")

    # Le tuteur n'a pas l'outil : pas d'appel au moteur, modèle par défaut.
    await ask(
        AskRequest(question="Pourquoi utilise-t-on chmod ?"), default, retriever, tools=Tools(deduction=engine, llms={"large": large})
    )
    assert engine.calls == 1 and "<moteur_diagnostic>" not in default.users[0]
