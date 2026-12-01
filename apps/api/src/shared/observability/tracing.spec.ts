import { BasicTracerProvider, InMemorySpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { isIgnoredIncoming, RedactingSpanProcessor, scrubParams, scrubUrl, startTracing, tracingEnabled } from './tracing';

describe('traçage OpenTelemetry', () => {
  it('reste désactivé sans collecteur, ou si OTEL_SDK_DISABLED=true', () => {
    expect(tracingEnabled({})).toBe(false);
    expect(startTracing({})).toBeNull();
    expect(tracingEnabled({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel:4318' })).toBe(true);
    expect(tracingEnabled({ OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: 'http://otel:4318/v1/traces' })).toBe(true);
    expect(tracingEnabled({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel:4318', OTEL_SDK_DISABLED: 'true' })).toBe(false);
  });

  it('masque la valeur des paramètres d’URL mais garde leurs noms', () => {
    expect(scrubUrl('/api/v1/kb/commands?q=mot%20de%20passe&platform=linux')).toBe('/api/v1/kb/commands?q=REDACTED&platform=REDACTED');
    expect(scrubUrl('https://api.example/x?token=abc#frag')).toBe('https://api.example/x?token=REDACTED#REDACTED');
    expect(scrubUrl('/api/v1/kb/commands/linux-ls')).toBe('/api/v1/kb/commands/linux-ls');
    expect(scrubUrl('/x?flag')).toBe('/x?flag');
    expect(scrubParams('q=jean.dupont@example.com')).toBe('q=REDACTED');
    expect(scrubParams('')).toBe('');
  });

  it('ignore les sondes de santé et la collecte Prometheus', () => {
    expect(isIgnoredIncoming('/api/v1/health/live')).toBe(true);
    expect(isIgnoredIncoming('/api/v1/health/ready?x=1')).toBe(true);
    expect(isIgnoredIncoming('/metrics')).toBe(true);
    expect(isIgnoredIncoming('/api/v1/kb/commands')).toBe(false);
    expect(isIgnoredIncoming(undefined)).toBe(false);
  });

  it('applique le masquage avant l’export des spans', async () => {
    const exporter = new InMemorySpanExporter();
    const provider = new BasicTracerProvider({ spanProcessors: [new RedactingSpanProcessor(), new SimpleSpanProcessor(exporter)] });
    const span = provider.getTracer('test').startSpan('GET');
    span.setAttributes({
      'url.full': 'http://localhost:4000/api/v1/kb/commands?q=secret',
      'url.query': 'q=secret&platform=linux',
      'http.target': '/api/v1/kb/commands?q=secret',
      'http.route': '/api/v1/kb/commands',
    });
    span.end();
    await provider.forceFlush();
    const [exported] = exporter.getFinishedSpans();
    expect(exported.attributes).toMatchObject({
      'url.full': 'http://localhost:4000/api/v1/kb/commands?q=REDACTED',
      'url.query': 'q=REDACTED&platform=REDACTED',
      'http.target': '/api/v1/kb/commands?q=REDACTED',
      'http.route': '/api/v1/kb/commands',
    });
    expect(JSON.stringify(exported.attributes)).not.toContain('secret');
    await provider.shutdown();
  });
});
