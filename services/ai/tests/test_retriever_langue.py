import httpx
import respx

from app.rag.retriever import CompositeRetriever, CoreApiRetriever, SemanticKbRetriever

CORE = "http://core/api/v1"

SHEET = {
    "slug": "linux-df",
    "name": "df",
    "platform": "linux",
    "riskLevel": "none",
    "summary": "Shows free disk space",
    "syntax": "df -h",
    "why": "Know which partition is full",
    "whenToUse": "The disk is full",
    "context": "",
    "risks": [],
    "parameters": [],
    "examples": [],
    "contentLocale": "en",
}


@respx.mock
async def test_fiches_lues_dans_la_langue_de_la_personne() -> None:
    search = respx.get(f"{CORE}/kb/commands").mock(return_value=httpx.Response(200, json=[{"slug": "linux-df"}]))
    detail = respx.get(f"{CORE}/kb/commands/linux-df").mock(return_value=httpx.Response(200, json=SHEET))
    composite = CompositeRetriever([(CoreApiRetriever(CORE), 2, "kb.search")]).in_language("en")
    [doc] = await composite.search("disk full", "linux")
    assert search.calls[0].request.headers["accept-language"] == "en"
    assert detail.calls[0].request.headers["accept-language"] == "en"
    # Intitulés dans la langue du contenu servi.
    assert doc.title == "SysMaster sheet : df"
    assert doc.text.startswith("Command : df (linux) — risk level none\nPurpose : Shows free disk space")


@respx.mock
async def test_fiche_pas_encore_traduite_rendue_avec_ses_intitules_francais() -> None:
    respx.get(f"{CORE}/kb/commands").mock(return_value=httpx.Response(200, json=[{"slug": "linux-df"}]))
    respx.get(f"{CORE}/kb/commands/linux-df").mock(
        return_value=httpx.Response(200, json={**SHEET, "summary": "Affiche l'espace libre", "contentLocale": "fr"})
    )
    [doc] = await CoreApiRetriever(CORE).in_language("en").search("disque", "linux")
    assert doc.title == "Fiche SysMaster : df"
    assert "Utilité : Affiche l'espace libre" in doc.text


def test_la_langue_suit_jusqu_a_la_source_de_la_recherche_semantique() -> None:
    semantic = SemanticKbRetriever(CoreApiRetriever(CORE), index=None).in_language("en")
    assert isinstance(semantic.source, CoreApiRetriever) and semantic.source.language == "en"
    # Une source sans notion de langue (documentation officielle, doublure de test) reste telle quelle.
    other = object()
    assert CompositeRetriever([(other, 1, None)]).in_language("en").parts[0][0] is other
