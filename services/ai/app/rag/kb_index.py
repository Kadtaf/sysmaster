"""Index sémantique des fiches SysMaster (Qdrant), en complément de la recherche par mots de l'API cœur.

Pourquoi : un apprenant décrit un symptôme (« nginx ne démarre plus »), pas une commande. La recherche
plein texte de l'API ne retrouve la bonne fiche que si les mots coïncident ; avec 150 fiches, elle se
trompe souvent (évaluation du 1er décembre 2026). Le vecteur dense rapproche les formulations de même sens.

Ce que l'index contient : seulement de quoi retrouver une fiche (nom, résumé, « quand l'utiliser »,
« pourquoi »), en français et, quand elle est traduite, en anglais : une question anglaise retrouve
ainsi la fiche par ses mots anglais (vecteur creux), pas seulement par le sens. Le contenu envoyé au modèle est toujours relu auprès de l'API au moment de la question :
une fiche dépubliée ou corrigée n'est jamais servie depuis un index périmé.
"""

import asyncio
import hashlib
import logging
import uuid
from collections.abc import Iterable
from dataclasses import dataclass

from qdrant_client import AsyncQdrantClient
from qdrant_client import models as m

from app.rag.embedder import Embedder
from app.rag.text import sparse_vector

log = logging.getLogger("sysmaster.ai.kb_index")

FIELDS = ("name", "summary", "whenToUse", "why")


@dataclass(frozen=True)
class KbEntry:
    slug: str
    platform: str
    text: str
    lang: str = "fr"

    @property
    def key(self) -> str:
        """Une entrée par fiche et par langue ; le français garde la clé d'origine (pas de réindexation)."""
        return self.slug if self.lang == "fr" else f"{self.slug}:{self.lang}"

    @property
    def digest(self) -> str:
        return hashlib.sha256(f"{self.platform}\n{self.text}".encode()).hexdigest()

    @classmethod
    def from_command(cls, c: dict) -> "KbEntry":
        text = "\n".join(str(c.get(k) or "") for k in FIELDS).strip()
        return cls(slug=c["slug"], platform=c["platform"], text=text, lang=c.get("contentLocale") or "fr")


def _point_id(key: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"sysmaster:kb:{key}"))


@dataclass(frozen=True)
class SyncReport:
    indexed: int
    unchanged: int
    removed: int


class KbIndex:
    def __init__(self, client: AsyncQdrantClient, embedder: Embedder, collection: str = "kb_commands", min_similarity: float = 0.3):
        self.client = client
        self.embedder = embedder
        self.collection = collection
        self.min_similarity = min_similarity

    async def ensure_collection(self) -> None:
        if await self.client.collection_exists(self.collection):
            info = await self.client.get_collection(self.collection)
            size = info.config.params.vectors["dense"].size
            if size != self.embedder.dim:
                # Contrairement à la documentation officielle, l'index des fiches se reconstruit en quelques
                # secondes depuis l'API : on le recrée plutôt que d'exiger une intervention.
                log.warning("modèle de plongement changé (%s → %s) : index des fiches recréé", size, self.embedder.dim)
                await self.client.delete_collection(self.collection)
            else:
                return
        await self.client.create_collection(
            self.collection,
            vectors_config={"dense": m.VectorParams(size=self.embedder.dim, distance=m.Distance.COSINE)},
            sparse_vectors_config={"sparse": m.SparseVectorParams(modifier=m.Modifier.IDF)},
        )
        await self.client.create_payload_index(self.collection, "platform", m.PayloadSchemaType.KEYWORD)

    async def _existing(self) -> dict[str, str]:
        """clé (fiche et langue) → empreinte du texte indexé."""
        found: dict[str, str] = {}
        offset = None
        while True:
            points, offset = await self.client.scroll(self.collection, limit=256, offset=offset, with_payload=["slug", "key", "digest"])
            found.update({p.payload.get("key", p.payload["slug"]): p.payload["digest"] for p in points})
            if offset is None:
                return found

    async def sync(self, entries: Iterable[KbEntry]) -> SyncReport:
        """Aligne l'index sur la liste complète des fiches publiées : ajoute, met à jour, retire.
        Seules les fiches dont le texte a changé sont recalculées (le plongement est la partie coûteuse)."""
        await self.ensure_collection()
        wanted = {e.key: e for e in entries}
        existing = await self._existing()
        changed = [e for e in wanted.values() if existing.get(e.key) != e.digest]
        if changed:
            dense = await asyncio.to_thread(self.embedder.embed, [e.text for e in changed], "passage")
            points = []
            for e, vec in zip(changed, dense, strict=True):
                idx, val = sparse_vector(e.text)
                vectors: dict = {"dense": vec}
                if idx:
                    vectors["sparse"] = m.SparseVector(indices=idx, values=val)
                points.append(
                    m.PointStruct(
                        id=_point_id(e.key),
                        vector=vectors,
                        payload={"slug": e.slug, "key": e.key, "lang": e.lang, "platform": e.platform, "digest": e.digest},
                    )
                )
            await self.client.upsert(self.collection, points=points)
        gone = [key for key in existing if key not in wanted]
        if gone:
            await self.client.delete(self.collection, points_selector=m.PointIdsList(points=[_point_id(k) for k in gone]))
        return SyncReport(indexed=len(changed), unchanged=len(wanted) - len(changed), removed=len(gone))

    async def search(self, question: str, platform: str | None, limit: int = 8) -> list[str]:
        """Slugs des fiches les plus proches, sens (dense) et mots (creux) fusionnés par RRF, toutes langues
        confondues : une fiche trouvée en français et en anglais n'est rendue qu'une fois, à son meilleur rang."""
        [dense] = await asyncio.to_thread(self.embedder.embed, [question], "query")
        idx, val = sparse_vector(question)
        where = m.Filter(must=[m.FieldCondition(key="platform", match=m.MatchValue(value=platform))]) if platform else None
        prefetch = [m.Prefetch(query=dense, using="dense", limit=30, filter=where, score_threshold=self.min_similarity)]
        if idx:
            prefetch.append(m.Prefetch(query=m.SparseVector(indices=idx, values=val), using="sparse", limit=30, filter=where))
        res = await self.client.query_points(
            self.collection, prefetch=prefetch, query=m.FusionQuery(fusion=m.Fusion.RRF), limit=limit * 2, with_payload=["slug"]
        )
        return list(dict.fromkeys(p.payload["slug"] for p in res.points))[:limit]
