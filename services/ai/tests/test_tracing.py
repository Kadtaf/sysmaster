import pytest
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from opentelemetry.trace import StatusCode

from app.llm.fake import FakeLlm
from app.llm.port import LlmResult
from app.tracing import QueryRedactingSpanProcessor, TracingLlm, scrub_query, setup_tracing, trace_headers, tracing_enabled

SECRET = "jean.dupont@example.com"


@pytest.fixture
def traced():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(QueryRedactingSpanProcessor())
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    yield provider, exporter
    provider.shutdown()


def test_desactive_sans_collecteur():
    assert not tracing_enabled({})
    assert setup_tracing({}) is None
    assert tracing_enabled({"OTEL_EXPORTER_OTLP_ENDPOINT": "http://otel:4318"})
    assert not tracing_enabled({"OTEL_EXPORTER_OTLP_ENDPOINT": "http://otel:4318", "OTEL_SDK_DISABLED": "true"})


def test_masque_les_valeurs_des_parametres_d_url(traced):
    assert scrub_query(f"q={SECRET}&page=2&flag=") == "q=REDACTED&page=REDACTED&flag=REDACTED"
    provider, exporter = traced
    provider.get_tracer("t").start_span("GET /x", attributes={"url.query": f"q={SECRET}", "url.path": "/x"}).end()
    (span,) = exporter.get_finished_spans()
    assert span.attributes["url.query"] == "q=REDACTED"
    assert span.attributes["url.path"] == "/x"


async def test_un_span_par_appel_au_modele_sans_le_texte(traced):
    provider, exporter = traced
    llm = TracingLlm(FakeLlm(), tracer_provider=provider)
    result = await llm.answer("système", f"Comment joindre {SECRET} ?")
    assert isinstance(result, LlmResult)
    (span,) = exporter.get_finished_spans()
    assert span.name == "llm answer"
    assert span.attributes["gen_ai.operation.name"] == "answer"
    assert span.attributes["sysmaster.llm.outcome"] == result.outcome
    assert "gen_ai.usage.input_tokens" in span.attributes
    assert SECRET not in str(dict(span.attributes))


async def test_le_flux_est_trace_de_bout_en_bout(traced):
    provider, exporter = traced
    llm = TracingLlm(FakeLlm(), tracer_provider=provider)
    items = [item async for item in llm.answer_stream("système", "question")]
    assert isinstance(items[-1], LlmResult)
    (span,) = exporter.get_finished_spans()
    assert span.name == "llm answer_stream"
    assert span.attributes["sysmaster.llm.partials"] == len(items) - 1


class Boom:
    async def extract(self, system: str, user: str):
        raise ValueError(f"sortie invalide : {SECRET}")


async def test_une_erreur_garde_le_type_mais_pas_le_message(traced):
    provider, exporter = traced
    with pytest.raises(ValueError):
        await TracingLlm(Boom(), tracer_provider=provider).extract("s", "u")
    (span,) = exporter.get_finished_spans()
    assert span.status.status_code == StatusCode.ERROR
    assert span.attributes["error.type"] == "ValueError"
    assert not span.events
    assert SECRET not in str(span.status.description)


def test_installe_le_fournisseur_avec_un_collecteur(monkeypatch):
    installed = []
    monkeypatch.setattr("app.tracing.trace.set_tracer_provider", installed.append)
    provider = setup_tracing({"OTEL_EXPORTER_OTLP_ENDPOINT": "http://127.0.0.1:9", "OTEL_SERVICE_NAME": "ia-test"})
    try:
        assert installed == [provider]
        assert provider.resource.attributes["service.name"] == "ia-test"
    finally:
        provider.shutdown()


def test_propage_la_trace_vers_l_api_coeur(traced):
    provider, _ = traced
    assert trace_headers() == {}  # traçage désactivé : aucun en-tête
    with provider.get_tracer("t").start_as_current_span("ask") as span:
        headers = trace_headers()
    assert headers["traceparent"].split("-")[1] == format(span.get_span_context().trace_id, "032x")
