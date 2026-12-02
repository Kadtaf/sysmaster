"""Récupération du contexte : fiches SysMaster (API cœur) puis documentation officielle (Qdrant).

Pourquoi les fiches passent par l'API et pas par la base : le service IA ne dépend pas du schéma
interne du cœur, et profite de la recherche déjà en place (insensible aux accents, ADR-012). Elles
sont donc toujours à jour, sans réindexation.
"""

import logging
import re
from collections.abc import Iterable
from dataclasses import dataclass, replace
from typing import Literal, Protocol

import httpx

from app.rag.index import DocsIndex
from app.rag.text import STOPWORDS
from app.tracing import trace_headers

log = logging.getLogger("sysmaster.ai.retriever")


@dataclass(frozen=True)
class Document:
    ref: int
    kind: Literal["kb_command", "official_doc"]
    title: str
    url: str
    slug: str | None
    text: str
    attribution: str | None = None


class Retriever(Protocol):
    async def search(self, question: str, platform: str | None, limit: int = 4) -> list[Document]: ...


def _render_command(c: dict) -> str:
    risks = "; ".join(f"{r['level']} : {r['text']}" for r in c.get("risks", []))
    params = "; ".join(f"{p['flag']} ({p['riskLevel']}) : {p['description']}" for p in c.get("parameters", [])[:8])
    examples = "\n".join(f"- {e['title']} : `{e['code']}` — {e['explanation']}" for e in c.get("examples", [])[:3])
    return (
        f"Commande : {c['name']} ({c['platform']}) — niveau de risque {c['riskLevel']}\n"
        f"Utilité : {c['summary']}\nSyntaxe : {c['syntax']}\nPourquoi : {c['why']}\nQuand : {c['whenToUse']}\n"
        f"Contexte : {c.get('context') or ''}\nRisques : {risks}\nParamètres : {params}\nExemples :\n{examples}"
    )


def keywords(question: str) -> str:
    """Question libre → requête « mot1 or mot2… » : la recherche plein texte exige sinon tous les mots."""
    words = [w for w in re.findall(r"[\w\-./]+", question.lower()) if len(w) >= 3 and w not in STOPWORDS]
    return " or ".join(dict.fromkeys(words))[:500]


def kb_document(ref: int, c: dict, public_url: str = "/commandes") -> Document:
    return Document(
        ref=ref,
        kind="kb_command",
        title=f"Fiche SysMaster : {c['name']}",
        url=f"{public_url}/{c['slug']}",
        slug=c["slug"],
        text=_render_command(c),
    )


class KbSource(Protocol):
    """Fiches SysMaster : recherche par mots (slugs classés) et lecture d'une fiche publiée."""

    async def hits(self, question: str, platform: str | None, limit: int) -> list[str]: ...

    async def fetch(self, slug: str) -> dict | None: ...


async def _documents(source: KbSource, slugs: list[str], public_url: str) -> list[Document]:
    docs: list[Document] = []
    for slug in slugs:
        c = await source.fetch(slug)
        if c is not None:
            docs.append(kb_document(len(docs) + 1, c, public_url))
    return docs


class CoreApiRetriever:
    def __init__(self, base_url: str, public_url: str = "/commandes", client: httpx.AsyncClient | None = None):
        self.base_url = base_url.rstrip("/")
        self.public_url = public_url
        self.client = client or httpx.AsyncClient(timeout=5.0)

    async def hits(self, question: str, platform: str | None, limit: int) -> list[str]:
        query = keywords(question)
        if not query:
            return []
        params = {"q": query}
        if platform:
            params["platform"] = platform
        res = await self.client.get(f"{self.base_url}/kb/commands", params=params, headers=trace_headers())
        res.raise_for_status()
        return [hit["slug"] for hit in res.json()[:limit]]

    async def fetch(self, slug: str) -> dict | None:
        detail = await self.client.get(f"{self.base_url}/kb/commands/{slug}", headers=trace_headers())
        return detail.json() if detail.status_code == 200 else None

    async def search(self, question: str, platform: str | None, limit: int = 4) -> list[Document]:
        return await _documents(self, await self.hits(question, platform, limit), self.public_url)

    async def published(self, platforms: Iterable[str]) -> list[dict]:
        """Toutes les fiches publiées, complètes (pour l'index sémantique). Par plateforme, 100 au plus
        chacune : au-delà, la liste serait tronquée sans le dire, donc on échoue franchement."""
        commands = []
        for platform in platforms:
            res = await self.client.get(
                f"{self.base_url}/kb/commands", params={"platform": platform, "limit": 100}, headers=trace_headers()
            )
            res.raise_for_status()
            hits = res.json()
            if len(hits) >= 100:
                raise RuntimeError(f"{platform} : 100 fiches ou plus, pagination à ajouter avant d'indexer")
            for hit in hits:
                if (c := await self.fetch(hit["slug"])) is not None:
                    commands.append(c)
        return commands


RRF_K = 60


class SemanticKbRetriever:
    """Fiches retrouvées par les mots (API cœur) et par le sens (index Qdrant), fusionnées par RRF.

    Le contenu vient toujours de l'API au moment de la question. Si l'index ne répond pas, ou ne connaît
    pas encore une fiche publiée à l'instant, la recherche par mots suffit."""

    def __init__(self, source: KbSource, index, public_url: str = "/commandes"):
        self.source = source
        self.index = index
        self.public_url = public_url

    async def search(self, question: str, platform: str | None, limit: int = 4) -> list[Document]:
        depth = max(limit * 2, 8)
        lexical = await self.source.hits(question, platform, depth)
        try:
            semantic = await self.index.search(question, platform, depth)
        except Exception as err:  # noqa: BLE001 — l'index est un plus, jamais une condition pour répondre
            log.warning("index sémantique des fiches indisponible (%s) : recherche par mots seule", type(err).__name__)
            semantic = []
        scores: dict[str, float] = {}
        best: dict[str, int] = {}
        for ranking in (lexical, semantic):
            for rank, slug in enumerate(ranking, start=1):
                scores[slug] = scores.get(slug, 0.0) + 1.0 / (RRF_K + rank)
                best[slug] = min(best.get(slug, rank), rank)
        ranked = sorted(scores, key=lambda s: (-scores[s], best[s], s))
        return (await _documents(self.source, ranked[: limit + 2], self.public_url))[:limit]


class OfficialDocsRetriever:
    def __init__(self, index: DocsIndex, sources: tuple[str, ...] = ()):
        self.index = index
        self.sources = sources

    async def search(self, question: str, platform: str | None, limit: int = 3) -> list[Document]:
        # Documentation prioritaire du domaine d'abord ; rien de pertinent : toutes les sources.
        passages = await self.index.search(question, platform, limit, self.sources) if self.sources else []
        if not passages:
            passages = await self.index.search(question, platform, limit)
        return [
            Document(
                ref=i,
                kind="official_doc",
                title=f"{p.source_name} : {p.section}",
                url=p.url,
                slug=None,
                text=p.text,
                attribution=p.attribution,
            )
            for i, p in enumerate(passages, start=1)
        ]


class CompositeRetriever:
    """Fiches d'abord (pédagogie maison, relue), puis documentation officielle (référence exacte).

    Une source en panne n'empêche pas de répondre avec l'autre : la réponse sera simplement moins
    étayée, et « non vérifiée » si plus rien n'est cité.
    """

    def __init__(self, parts: list[tuple[Retriever, int]] | list[tuple[Retriever, int, str | None]]):
        # Troisième élément : l'outil de profil qui ouvre cette source (kb.search, rag.search), ou None.
        self.parts: list[tuple[Retriever, int, str | None]] = [(p[0], p[1], p[2] if len(p) > 2 else None) for p in parts]

    def restricted(self, tools: frozenset[str], doc_sources: tuple[str, ...] = ()) -> "CompositeRetriever":
        """Les sources que le profil autorise ; la documentation officielle filtrée sur celle du domaine."""
        parts: list[tuple[Retriever, int, str | None]] = []
        for retriever, n, tool in self.parts:
            if tool is not None and tool not in tools:
                continue
            if isinstance(retriever, OfficialDocsRetriever) and doc_sources:
                retriever = OfficialDocsRetriever(retriever.index, doc_sources)
            parts.append((retriever, n, tool))
        return CompositeRetriever(parts)

    async def search(self, question: str, platform: str | None, limit: int = 6) -> list[Document]:
        docs: list[Document] = []
        for retriever, n, _ in self.parts:
            try:
                found = await retriever.search(question, platform, n)
            except Exception as err:  # noqa: BLE001 — une source indisponible ne doit pas bloquer la réponse
                log.warning("source de contexte indisponible (%s) : %s", type(retriever).__name__, err)
                continue
            docs += [replace(d, ref=len(docs) + i) for i, d in enumerate(found, start=1)]
        return docs[:limit]
