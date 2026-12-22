"""Langue de la personne : le modèle répond dans sa langue, et les garde-fous écrivent dans la même."""

from app.agents.profiles import CORE, core, system_prompt
from app.diagnostic.extract import system_prompt as extract_prompt
from app.guardrails.output import enforce
from app.rag.retriever import Document
from app.schemas import AskRequest, CatalogueSymptom, DraftAnswer, DraftStep, ExtractRequest
from tests.test_api import client

DOCS = [Document(ref=1, kind="kb_command", title="df", url="/commandes/linux-df", slug="linux-df", text="df")]


def test_le_socle_ne_change_que_par_la_consigne_de_langue() -> None:
    assert core("fr") == CORE
    en = core("en")
    assert "Réponds en anglais" in en and "Réponds en français" not in en
    assert "traduis en anglais" in en
    # Les règles de sécurité restent identiques.
    assert "Ne minimise jamais un risque." in en and "comprendre avant d'exécuter" in en
    assert system_prompt("tutor", None, None, "en").startswith(en)
    assert system_prompt("tutor", None).startswith(CORE)


def test_la_langue_par_defaut_reste_le_francais() -> None:
    assert AskRequest(question="Pourquoi ?").language == "fr"
    assert AskRequest.model_validate({"question": "Why?", "language": "en"}).language == "en"


def test_les_notes_des_garde_fous_suivent_la_langue() -> None:
    step = DraftStep(title="Wipe", why="", how="", command="rm -rf /tmp/x", shell="bash", when="", risk="low", risk_note="")
    draft = DraftAnswer(summary="s", explanation="e", steps=[step], source_refs=[1, 9], check_questions=[])
    en = enforce(draft, DOCS, "en")
    assert en.notes == [
        "Citation [9] ignored: this document was not provided.",
        "Step “Wipe”: risk raised from low to critical (forced recursive rm).",
        "Step “Wipe”: command removed, as it had no explanation.",
    ]
    assert en.steps[0].risk_note == "Risk not described: check before running."
    assert enforce(draft, DOCS).notes[0] == "Citation [9] ignorée : ce document n'a pas été fourni."


def test_l_extraction_dit_la_langue_des_explications() -> None:
    req = ExtractRequest(platform="linux", catalogue=[CatalogueSymptom(code="disk_full", label="disque plein")], language="en")
    assert "Langue des explications : anglais." in extract_prompt(req)
    assert "Langue des explications : français." in extract_prompt(req.model_copy(update={"language": "fr"}))


def test_reponse_en_anglais_de_bout_en_bout() -> None:
    res = client().post(
        "/v1/ask", json={"question": "My disk is full on Linux", "language": "en"}, headers={"x-ai-token": "dev-only-ai-token"}
    )
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert answer["summary"].startswith("Demonstration answer")
    assert answer["steps"][0]["riskNote"] == "None: read only."
