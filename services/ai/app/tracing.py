"""Traces OpenTelemetry du service IA.

Désactivées tant que OTEL_EXPORTER_OTLP_ENDPOINT n'est pas renseigné : FastAPI voit alors le fournisseur
« no-op » d'OpenTelemetry et ne crée aucun span. Activées, elles partent en OTLP/HTTP vers le même
collecteur que l'API cœur, qui transmet l'en-tête traceparent : une question suit un seul fil,
du navigateur jusqu'au modèle.

Données personnelles (RGPD) : ni question, ni réponse, ni corps de requête ne sont enregistrés. Les spans
du modèle ne portent que l'opération, le modèle, l'issue et le nombre de jetons ; les valeurs des
paramètres d'URL sont masquées.
"""

import os
from collections.abc import AsyncIterator, Mapping
from typing import Any
from urllib.parse import parse_qsl, urlencode

from opentelemetry import context as otel_context
from opentelemetry import propagate, trace
from opentelemetry.sdk.trace import Span, SpanProcessor, TracerProvider

from app.llm.port import Llm, LlmResult
from app.schemas import DraftAnswer, DraftExtraction, DraftLab, DraftQuiz, DraftScreenshot, DraftSearchQuery

TRACER = "sysmaster.ai"


def tracing_enabled(env: Mapping[str, str] = os.environ) -> bool:
    endpoint = env.get("OTEL_EXPORTER_OTLP_ENDPOINT") or env.get("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT")
    return bool(endpoint) and env.get("OTEL_SDK_DISABLED", "").lower() != "true"


def trace_headers() -> dict[str, str]:
    """En-têtes W3C (traceparent) à joindre aux appels vers l'API cœur, pour rester dans la même trace.
    Vide quand le traçage est désactivé."""
    headers: dict[str, str] = {}
    propagate.inject(headers)
    return headers


def scrub_query(query: str) -> str:
    """Garde le nom de chaque paramètre d'URL, remplace sa valeur."""
    return urlencode([(key, "REDACTED") for key, _ in parse_qsl(query, keep_blank_values=True)])


class QueryRedactingSpanProcessor(SpanProcessor):
    """FastAPI pose url.query à la création du span serveur : on le masque aussitôt, avant tout export."""

    def on_start(self, span: Span, parent_context: otel_context.Context | None = None) -> None:
        query = (span.attributes or {}).get("url.query")
        if isinstance(query, str) and query:
            span.set_attribute("url.query", scrub_query(query))


def setup_tracing(env: Mapping[str, str] = os.environ) -> TracerProvider | None:
    """Installe le fournisseur global si un collecteur est configuré. L'échantillonnage suit
    OTEL_TRACES_SAMPLER / OTEL_TRACES_SAMPLER_ARG (par défaut : tout, en respectant le parent)."""
    if not tracing_enabled(env):
        return None
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace.export import BatchSpanProcessor

    provider = TracerProvider(
        resource=Resource.create(
            {
                "service.name": env.get("OTEL_SERVICE_NAME") or "sysmaster-ai",
                "service.version": env.get("APP_VERSION") or "dev",
                "deployment.environment.name": env.get("APP_ENV") or "development",
            }
        )
    )
    # L'ordre compte : le masquage s'applique avant que le lot ne parte vers le collecteur.
    provider.add_span_processor(QueryRedactingSpanProcessor())
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)
    return provider


def _record(span: trace.Span, result: LlmResult[Any]) -> None:
    span.set_attributes(
        {
            "gen_ai.response.model": result.model,
            "gen_ai.usage.input_tokens": result.usage.input_tokens,
            "gen_ai.usage.output_tokens": result.usage.output_tokens,
            "gen_ai.usage.cache_read.input_tokens": result.usage.cache_read_tokens,
            "sysmaster.llm.outcome": result.outcome,
        }
    )


def _fail(span: trace.Span, exc: Exception) -> None:
    # Le type seul (ex. RateLimitError) : assez pour le diagnostic, sans contenu.
    span.set_attribute("error.type", type(exc).__name__)
    span.set_status(trace.Status(trace.StatusCode.ERROR, type(exc).__name__))


class TracingLlm:
    """Enveloppe d'un Llm : un span par appel au modèle, la mesure la plus utile pour expliquer une réponse lente.
    Placée à l'extérieur de RedactingLlm ; elle ne lit de toute façon jamais le texte envoyé."""

    def __init__(self, inner: Llm, tracer_provider: trace.TracerProvider | None = None):
        self.inner = inner
        self.tracer_provider = tracer_provider

    def _tracer(self) -> trace.Tracer:
        # Résolu à chaque appel : le fournisseur global peut être installé après la création de l'enveloppe.
        return trace.get_tracer(TRACER, tracer_provider=self.tracer_provider)

    async def _call(self, operation: str, call: Any) -> LlmResult[Any]:
        tracer = self._tracer()
        # Pas de record_exception : le message d'une erreur de validation peut citer la sortie du modèle.
        with tracer.start_as_current_span(
            f"llm {operation}", kind=trace.SpanKind.CLIENT, record_exception=False, set_status_on_exception=False
        ) as span:
            span.set_attribute("gen_ai.operation.name", operation)
            try:
                result = await call
            except Exception as exc:
                _fail(span, exc)
                raise
            _record(span, result)
            return result

    async def answer(self, system: str, user: str) -> LlmResult[DraftAnswer]:
        return await self._call("answer", self.inner.answer(system, user))

    async def answer_stream(self, system: str, user: str) -> AsyncIterator[dict[str, Any] | LlmResult[DraftAnswer]]:
        tracer = self._tracer()
        # Span non rattaché au contexte courant : un générateur peut être repris dans un autre contexte.
        span = tracer.start_span("llm answer_stream", kind=trace.SpanKind.CLIENT, attributes={"gen_ai.operation.name": "answer_stream"})
        partials = 0
        try:
            async for item in self.inner.answer_stream(system, user):
                if isinstance(item, LlmResult):
                    _record(span, item)
                else:
                    partials += 1
                yield item
        except Exception as exc:
            _fail(span, exc)
            raise
        finally:
            span.set_attribute("sysmaster.llm.partials", partials)
            span.end()

    async def extract(self, system: str, user: str) -> LlmResult[DraftExtraction]:
        return await self._call("extract", self.inner.extract(system, user))

    async def rewrite_query(self, system: str, user: str) -> LlmResult[DraftSearchQuery]:
        return await self._call("rewrite_query", self.inner.rewrite_query(system, user))

    async def generate_quiz(self, system: str, user: str) -> LlmResult[DraftQuiz]:
        return await self._call("generate_quiz", self.inner.generate_quiz(system, user))

    async def generate_lab(self, system: str, user: str) -> LlmResult[DraftLab]:
        return await self._call("generate_lab", self.inner.generate_lab(system, user))

    async def describe_image(self, system: str, user: str, image_base64: str, media_type: str) -> LlmResult[DraftScreenshot]:
        return await self._call("describe_image", self.inner.describe_image(system, user, image_base64, media_type))
