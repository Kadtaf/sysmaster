import base64

import pytest
from fastapi.testclient import TestClient

from app.diagnostic.screenshot import InvalidImageError, check_image, describe
from app.llm.fake import FakeLlm
from app.llm.port import LlmResult
from app.llm.redacting import RedactingLlm
from app.main import app, get_llm
from app.schemas import DraftScreenshot, ScreenshotRequest

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).decode()
TOKEN = {"x-ai-token": "dev-only-ai-token"}


def client() -> TestClient:
    app.dependency_overrides[get_llm] = lambda: FakeLlm()
    return TestClient(app)


def test_capture_lue_et_reponse_masquee() -> None:
    res = client().post(
        "/v1/diagnostic/screenshot", json={"platform": "windows", "mediaType": "image/png", "imageBase64": PNG}, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert "Erreur 1053" in body["visibleText"]
    assert "support@exemple.fr" not in body["visibleText"] and "[e-mail masqué]" in body["visibleText"]
    assert body["masked"] == {"email": 1}
    assert body["isScreenshot"] is True and body["outcome"] == "answered"


def test_jeton_obligatoire() -> None:
    assert (
        client().post("/v1/diagnostic/screenshot", json={"platform": "windows", "mediaType": "image/png", "imageBase64": PNG}).status_code
        == 401
    )


@pytest.mark.parametrize(
    ("data", "media_type", "message"),
    [
        (PNG, "image/jpeg", "ne correspond pas"),  # PNG annoncé en JPEG
        (base64.b64encode(b"<svg onload=alert(1)>" + b" " * 32).decode(), "image/png", "ne correspond pas"),
        ("pas du base64 !!!!!!!!!!", "image/png", "mal encodée"),
        (base64.b64encode(b"RIFF\x00\x00\x00\x00WAVE" + b"\x00" * 16).decode(), "image/webp", "ne correspond pas"),
    ],
)
def test_image_refusee(data: str, media_type: str, message: str) -> None:
    with pytest.raises(InvalidImageError, match=message):
        check_image(data, media_type)
    res = client().post(
        "/v1/diagnostic/screenshot", json={"platform": "windows", "mediaType": media_type, "imageBase64": data}, headers=TOKEN
    )
    assert res.status_code == 422


def test_image_trop_lourde() -> None:
    big = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * (5 * 1024 * 1024)).decode()
    with pytest.raises(InvalidImageError, match="trop lourde"):
        check_image(big, "image/png")


class Recorder:
    def __init__(self):
        self.calls = []

    async def describe_image(self, system, user, image_base64, media_type):
        self.calls.append((user, image_base64, media_type))
        return LlmResult(
            draft=DraftScreenshot(visible_text="", description="Photo d'un chat.", is_screenshot=False), outcome="answered", model="x"
        )


async def test_l_image_arrive_intacte_au_modele_et_le_contexte_est_masque() -> None:
    inner = Recorder()
    res = await describe(ScreenshotRequest(platform="linux", media_type="image/png", image_base64=PNG), RedactingLlm(inner))
    [(user, image, media_type)] = inner.calls
    assert image == PNG and media_type == "image/png" and "linux" in user
    assert res.is_screenshot is False and res.visible_text == ""
