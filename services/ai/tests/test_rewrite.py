"""Réécriture de la question avant la recherche : ajoute des requêtes, ne retire jamais la question d'origine."""

from app.config import Settings
from app.llm.fake import FakeLlm
from app.llm.port import LlmResult
from app.main import get_rewriter
from app.orchestrator import Tools, ask
from app.rag.retriever import Document
from app.rag.rewrite import clean_queries, fuse
from app.schemas import AskRequest, DraftSearchQuery, Usage


def doc(slug: str, kind: str = "kb_command") -> Document:
    return Document(0, kind, slug, f"/commandes/{slug}", slug if kind == "kb_command" else None, f"texte {slug}")  # type: ignore[arg-type]


class ByQuery:
    """Recherche factice : un classement par requête, et le journal des requêtes."""

    def __init__(self, results: dict[str, list[Document]]):
        self.results, self.calls = results, []

    async def search(self, question, platform, limit=4):
        self.calls.append(question)
        return [d for d in self.results.get(question, [])]


class Rewriter(FakeLlm):
    def __init__(self, queries: list[str] | None = None, fail: bool = False):
        super().__init__()
        self.queries, self.fail, self.seen = queries or [], fail, ""

    async def rewrite_query(self, system, user):
        if self.fail:
            raise RuntimeError("API indisponible")
        self.seen = user
        return LlmResult(DraftSearchQuery(queries=self.queries), "answered", "petit", Usage(input_tokens=100, output_tokens=20))


QUESTION = "Mon site ne répond plus depuis la mise à jour"


async def test_les_requetes_reecrites_s_ajoutent_a_la_question_et_leur_cout_compte() -> None:
    retriever = ByQuery(
        {QUESTION: [doc("curl")], "statut du service nginx": [doc("systemctl"), doc("curl")], "journaux nginx": [doc("journalctl")]}
    )
    rewriter = Rewriter(["statut du service nginx", "journaux nginx"])
    seen: list[Document] = []
    res = await ask(AskRequest(question=QUESTION), FakeLlm(), retriever, tools=Tools(rewriter=rewriter, observe=seen.extend))
    assert retriever.calls == [QUESTION, "statut du service nginx", "journaux nginx"]
    assert QUESTION in rewriter.seen
    # « curl », trouvé deux fois, passe en tête ; deux fiches au plus : le plus que rendait une seule recherche.
    assert [d.slug for d in seen] == ["curl", "systemctl"]
    assert [d.ref for d in seen] == [1, 2]
    assert res.usage.input_tokens >= 100 and res.usage.output_tokens >= 20


async def test_sans_reecriture_ou_en_cas_d_erreur_la_recherche_d_origine() -> None:
    retriever = ByQuery({QUESTION: [doc("curl")]})
    seen: list[Document] = []
    await ask(AskRequest(question=QUESTION), FakeLlm(), retriever, tools=Tools(rewriter=Rewriter(fail=True), observe=seen.extend))
    assert retriever.calls == [QUESTION] and [d.slug for d in seen] == ["curl"]
    retriever.calls.clear()
    await ask(AskRequest(question=QUESTION), FakeLlm(), retriever, tools=Tools(rewriter=Rewriter([])))
    assert retriever.calls == [QUESTION]


def test_requetes_nettoyees_et_bornees() -> None:
    draft = DraftSearchQuery(queries=["  journaux   nginx ", QUESTION.upper(), "", "journaux nginx", "a", "b", "c", "x" * 500])
    assert clean_queries(draft, QUESTION) == ["journaux nginx", "a", "b"]
    assert clean_queries(None, QUESTION) == []
    assert len(clean_queries(DraftSearchQuery(queries=["x" * 500]), QUESTION)[0]) == 120


def test_fusion_garde_les_quotas_par_source() -> None:
    fused = fuse([[doc("a"), doc("b"), doc("https://doc/1", "official_doc")], [doc("c"), doc("b")]])
    assert [(d.kind, d.title) for d in fused] == [("kb_command", "b"), ("kb_command", "a"), ("official_doc", "https://doc/1")]
    assert [d.ref for d in fused] == [1, 2, 3]


def test_reecriture_seulement_avec_le_vrai_modele_et_le_reglage() -> None:
    assert get_rewriter(Settings(ai_llm="fake", ai_query_rewrite=True)) is None
    token = "t" * 40
    assert get_rewriter(Settings(ai_llm="claude", ai_service_token=token)) is None
    assert get_rewriter(Settings(ai_llm="claude", ai_service_token=token, ai_query_rewrite=True)) is not None
