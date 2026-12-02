import pytest

from app.agents.profiles import system_prompt
from app.agents.router import route


@pytest.mark.parametrize(
    ("question", "platform", "agent", "domain"),
    [
        ("Mon PC redémarre tout seul quand je joue", None, "diagnostician", None),
        ("Écran bleu après la mise à jour de Windows", None, "diagnostician", "windows"),
        ("Quelle différence entre systemctl start et enable ?", None, "tutor", "linux"),
        ("Comment fonctionne le DNS ?", None, "tutor", "network"),
        ("nginx ne démarre plus", "linux", "diagnostician", "linux"),
        ("Qu'est-ce qu'un volume ?", "docker", "tutor", "docker"),
        ("Par quels routeurs passent mes paquets ?", None, "tutor", "network"),
    ],
)
def test_route(question: str, platform: str | None, agent: str, domain: str | None) -> None:
    r = route(question, platform)
    assert (r.agent, r.domain) == (agent, domain)


def test_prompt_systeme_stable_pour_le_cache() -> None:
    # Même profil → même texte, octet pour octet (sinon le cache de prompt ne sert jamais).
    assert system_prompt("tutor", "linux") == system_prompt("tutor", "linux")
    assert "comprendre avant d'exécuter" in system_prompt("diagnostician", None)


class CallLog:
    """Retriever factice : note les plateformes demandées, ne trouve rien hors de `found`."""

    def __init__(self, found: set[str | None]):
        self.found = found
        self.calls: list[str | None] = []

    async def search(self, question, platform, limit=4):
        from app.rag.retriever import Document

        self.calls.append(platform)
        return [Document(1, "kb_command", "Fiche", "/commandes/x", "x", "texte")] if platform in self.found else []


async def test_filtre_rag_du_domaine_quand_la_question_nomme_la_plateforme():
    from app.orchestrator import retrieve

    log = CallLog({"linux", None})
    assert await retrieve(log, "Comment voir les ports en écoute sur ma machine Linux ?", None, "linux")
    assert log.calls == ["linux"]


async def test_repli_sur_toutes_les_plateformes_si_le_domaine_ne_donne_rien():
    from app.orchestrator import retrieve

    log = CallLog({None})
    assert await retrieve(log, "question", None, "windows")
    assert log.calls == ["windows", None]


@pytest.mark.parametrize(
    ("platform", "domain", "expected"), [("windows", "linux", ["windows"]), (None, "docker", [None]), (None, None, [None])]
)
async def test_plateforme_choisie_ou_domaine_sans_filtre(platform, domain, expected):
    from app.orchestrator import retrieve

    log = CallLog({"windows", None})
    await retrieve(log, "question", platform, domain)
    assert log.calls == expected
