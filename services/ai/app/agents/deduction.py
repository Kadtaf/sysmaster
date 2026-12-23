"""Outil « deduction.rank » : faire classer par le moteur de diagnostic de SysMaster les causes
probables de la panne décrite dans une question, avant que le modèle ne réponde.

Pourquoi : le moteur bayésien est relu et calibré (docs/01 §8.5) ; le modèle, lui, peut se laisser
porter par une cause spectaculaire. Lui donner le classement du moteur garde une seule vérité sur les
causes, entre la page Diagnostic et l'assistant. Le moteur ne connaît aujourd'hui que Windows : pour
le reste, il ne reconnaît aucun symptôme et l'outil n'ajoute rien.

En panne ou lent, l'outil se tait : la réponse se fait sans lui.
"""

import logging

import httpx

from app.tracing import trace_headers

log = logging.getLogger("sysmaster.ai.deduction")

RISK = {"none": "aucun risque", "low": "risque faible", "medium": "risque moyen", "high": "risque élevé", "critical": "risque critique"}


def render(result: dict) -> str | None:
    hypotheses = result.get("hypotheses") or []
    if not hypotheses:
        return None
    lines = [
        f"Symptômes reconnus : {', '.join(result.get('symptoms') or [])}. "
        f"Confiance du moteur : {round(100 * float(result.get('confidence') or 0))} %."
    ]
    for i, h in enumerate(hypotheses, start=1):
        lines.append(f"{i}. {h['label']} ({round(100 * float(h['probability']))} %) : {h['explanation']}")
        lines += [f"   - {r}" for r in (h.get("reasoning") or [])[:3]]
        steps = "; ".join(f"{s['step']} ({RISK.get(s['risk'], s['risk'])})" for s in (h.get("actionPlan") or [])[:4])
        if steps:
            lines.append(f"   Plan du moteur : {steps}")
    return "\n".join(lines)


class DeductionTool:
    def __init__(self, base_url: str, token: str, client: httpx.AsyncClient | None = None, timeout: float = 3.0):
        self.url = f"{base_url.rstrip('/')}/ai/deduction"
        self.token = token
        self.client = client or httpx.AsyncClient(timeout=timeout)

    async def context(self, question: str, platform: str | None, language: str = "fr") -> str | None:
        # La langue permet au moteur de reconnaître les mots anglais d'une question et de répondre
        # avec ses textes traduits ; le modèle répond de toute façon dans la langue de la personne.
        try:
            res = await self.client.post(
                self.url,
                json={"platform": platform, "text": question[:5000], "language": language},
                headers={"x-ai-token": self.token, **trace_headers()},
            )
            res.raise_for_status()
            return render(res.json())
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as err:
            log.warning("moteur de diagnostic indisponible (%s) : réponse sans son classement", type(err).__name__)
            return None
