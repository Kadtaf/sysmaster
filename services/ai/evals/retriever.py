"""Recherche hors ligne sur l'instantané des fiches (evals/fixtures/kb.json).

Approximation volontairement simple de la recherche plein texte de l'API (mots communs, sans
accents) : elle rend l'évaluation rejouable sans base ni réseau. Pour mesurer la vraie recherche,
lancer l'évaluation avec --core-url.
"""

import json
import re
import unicodedata
from pathlib import Path

from app.rag.retriever import Document, kb_document, keywords

KB = Path(__file__).parent / "fixtures" / "kb.json"


def _words(text: str) -> set[str]:
    flat = "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c))
    return {w for w in re.findall(r"[\w\-]+", flat) if len(w) >= 3}


class SnapshotRetriever:
    def __init__(self, path: Path = KB):
        self.commands = json.loads(path.read_text(encoding="utf-8"))
        self.by_slug = {c["slug"]: c for c in self.commands}

    async def search(self, question: str, platform: str | None, limit: int = 4) -> list[Document]:
        return [kb_document(i, self.by_slug[s]) for i, s in enumerate(await self.hits(question, platform, limit), start=1)]

    async def fetch(self, slug: str) -> dict | None:
        return self.by_slug.get(slug)

    async def hits(self, question: str, platform: str | None, limit: int) -> list[str]:
        query = _words(keywords(question).replace(" or ", " "))
        scored = []
        for c in self.commands:
            if platform and c["platform"] != platform:
                continue
            name = _words(c["name"])
            body = _words(" ".join(str(c.get(k) or "") for k in ("summary", "why", "whenToUse")))
            score = 3 * len(query & name) + len(query & body)
            if score:
                scored.append((score, c["slug"], c))
        scored.sort(key=lambda x: (-x[0], x[1]))
        return [slug for _, slug, _ in scored[:limit]]
