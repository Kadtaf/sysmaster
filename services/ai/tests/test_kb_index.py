import pytest
from qdrant_client import AsyncQdrantClient

from app.rag.embedder import HashEmbedder
from app.rag.kb_index import KbEntry, KbIndex
from app.rag.retriever import SemanticKbRetriever

COMMANDS = {
    "linux-df": {
        "slug": "linux-df",
        "name": "df",
        "platform": "linux",
        "summary": "Affiche l'espace disque libre",
        "whenToUse": "Le disque est plein",
    },
    "linux-du": {
        "slug": "linux-du",
        "name": "du",
        "platform": "linux",
        "summary": "Taille des dossiers",
        "whenToUse": "Trouver ce qui remplit le disque",
    },
    "windows-chkdsk": {
        "slug": "windows-chkdsk",
        "name": "chkdsk",
        "platform": "windows",
        "summary": "Vérifie le disque",
        "whenToUse": "Secteurs défectueux",
    },
}


def full(c: dict) -> dict:
    return {**c, "riskLevel": "none", "syntax": c["name"], "why": "", "context": "", "risks": [], "parameters": [], "examples": []}


@pytest.fixture
async def index():
    idx = KbIndex(AsyncQdrantClient(location=":memory:"), HashEmbedder(), "test_kb", min_similarity=0.0)
    yield idx
    await idx.client.close()


async def test_synchronisation_incrementale(index):
    entries = [KbEntry.from_command(c) for c in COMMANDS.values()]
    await index.sync(entries)
    r = await index.sync(entries)
    assert (r.indexed, r.unchanged, r.removed) == (0, 3, 0)
    changed = [*entries[:2], KbEntry("windows-chkdsk", "windows", "Vérifie et répare le disque")]
    r = await index.sync(changed)
    assert (r.indexed, r.unchanged, r.removed) == (1, 2, 0)
    r = await index.sync(changed[:1])
    assert (r.indexed, r.unchanged, r.removed) == (0, 1, 2)
    assert await index.search("disque", None) == ["linux-df"]


async def test_premiere_synchronisation_et_filtre_de_plateforme(index):
    r = await index.sync(KbEntry.from_command(c) for c in COMMANDS.values())
    assert (r.indexed, r.unchanged, r.removed) == (3, 0, 0)
    assert set(await index.search("disque plein", "linux")) <= {"linux-df", "linux-du"}
    assert await index.search("secteurs défectueux", "windows") == ["windows-chkdsk"]


async def test_changement_de_modele_recree_l_index(index):
    await index.sync([KbEntry.from_command(COMMANDS["linux-df"])])
    other = KbIndex(index.client, HashEmbedder(dim=64), "test_kb", min_similarity=0.0)
    r = await other.sync([KbEntry.from_command(COMMANDS["linux-df"])])
    assert r.indexed == 1


class Source:
    def __init__(self, lexical: list[str]):
        self.lexical = lexical
        self.fetched: list[str] = []

    async def hits(self, question, platform, limit):
        return self.lexical[:limit]

    async def fetch(self, slug):
        self.fetched.append(slug)
        return full(COMMANDS[slug]) if slug in COMMANDS else None


class FixedIndex:
    def __init__(self, slugs=None, fail=False):
        self.slugs = slugs or []
        self.fail = fail

    async def search(self, question, platform, limit=8):
        if self.fail:
            raise ConnectionError("qdrant")
        return self.slugs[:limit]


async def test_fusion_des_mots_et_du_sens():
    # du est 2e par les mots et 1er par le sens : il passe devant df, 1er par les mots seulement.
    retriever = SemanticKbRetriever(Source(["linux-df", "linux-du"]), FixedIndex(["linux-du", "windows-chkdsk"]))
    docs = await retriever.search("disque plein", None, limit=2)
    assert [d.slug for d in docs] == ["linux-du", "linux-df"]
    assert [d.ref for d in docs] == [1, 2]


async def test_une_fiche_retiree_entre_temps_est_ignoree():
    source = Source([])
    docs = await SemanticKbRetriever(source, FixedIndex(["linux-absente", "linux-df"])).search("disque", None, limit=1)
    assert [d.slug for d in docs] == ["linux-df"]


async def test_index_en_panne_recherche_par_mots_seule():
    docs = await SemanticKbRetriever(Source(["linux-df"]), FixedIndex(fail=True)).search("disque", None)
    assert [d.slug for d in docs] == ["linux-df"]


async def test_index_bilingue_une_fiche_rendue_une_fois(index):
    df_en = {**COMMANDS["linux-df"], "summary": "Shows free disk space", "whenToUse": "The disk is full", "contentLocale": "en"}
    entries = [*(KbEntry.from_command(c) for c in COMMANDS.values()), KbEntry.from_command(df_en)]
    assert entries[-1].key == "linux-df:en" and entries[0].key == "linux-df"
    r = await index.sync(entries)
    assert (r.indexed, r.unchanged, r.removed) == (4, 0, 0)
    # Les mots anglais retrouvent la fiche ; française et anglaise ne la rendent qu'une fois.
    assert (await index.search("free disk space", "linux"))[0] == "linux-df"
    assert (await index.search("disque", "linux")).count("linux-df") == 1
    # La traduction retirée (fiche plus traduite) disparaît seule de l'index.
    r = await index.sync(entries[:3])
    assert (r.indexed, r.unchanged, r.removed) == (0, 3, 1)
