import { diag, DiagConsoleLogger, DiagLogLevel, type Context } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, type Span, type SpanProcessor } from '@opentelemetry/sdk-trace-base';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';

/**
 * Traces distribuées OpenTelemetry (API → PostgreSQL, API → service IA).
 *
 * Désactivées tant que OTEL_EXPORTER_OTLP_ENDPOINT n'est pas renseigné : aucun coût, aucun envoi.
 * Activées, elles partent en OTLP/HTTP vers un collecteur (Tempo, Jaeger, Grafana Alloy…).
 *
 * Données personnelles (RGPD) : les valeurs des paramètres d'URL sont masquées (une recherche peut
 * contenir du texte libre), aucun en-tête ni corps n'est enregistré, et les requêtes SQL sont
 * enregistrées sans leurs valeurs (requêtes paramétrées).
 */

/** Attributs d'URL qui peuvent porter une chaîne de requête, selon les deux générations de conventions. */
const URL_ATTRIBUTES = ['url.full', 'http.url', 'http.target'];

/** Remplace la valeur de chaque paramètre d'une URL par « REDACTED » en gardant les noms (utiles au diagnostic). */
export function scrubUrl(url: string): string {
  const q = url.indexOf('?');
  return q < 0 ? url : `${url.slice(0, q)}?${scrubParams(url.slice(q + 1))}`;
}

/** Même masquage pour une chaîne de requête seule (attribut url.query, sans « ? »). */
export function scrubParams(query: string): string {
  if (!query) return query;
  const [params, fragment] = query.split('#', 2);
  const scrubbed = params
    .split('&')
    .filter(Boolean)
    .map((pair) => {
      const name = pair.split('=', 1)[0];
      return pair.includes('=') ? `${name}=REDACTED` : name;
    })
    .join('&');
  return fragment === undefined ? scrubbed : `${scrubbed}#REDACTED`;
}

/** Masque les paramètres d'URL juste avant la fin de chaque span, avant tout export. */
export class RedactingSpanProcessor implements SpanProcessor {
  onStart(_span: Span, _context: Context): void {}

  onEnding(span: Span): void {
    for (const key of [...URL_ATTRIBUTES, 'url.query']) {
      const value = span.attributes[key];
      if (typeof value !== 'string' || !value) continue;
      const scrubbed = key === 'url.query' ? scrubParams(value) : scrubUrl(value);
      if (scrubbed !== value) span.setAttribute(key, scrubbed);
    }
  }

  onEnd(): void {}
  forceFlush(): Promise<void> {
    return Promise.resolve();
  }
  shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

/** Requêtes entrantes jamais tracées : sondes de santé (toutes les 10 s) et collecte Prometheus. */
export function isIgnoredIncoming(url: string | undefined): boolean {
  const path = (url ?? '').split('?', 1)[0];
  return path === '/metrics' || path.startsWith('/api/v1/health');
}

let provider: NodeTracerProvider | null = null;

export function tracingEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT || env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT) && env.OTEL_SDK_DISABLED !== 'true';
}

/**
 * Démarre le traçage si un collecteur est configuré. Doit s'exécuter avant le chargement
 * d'Express, de Nest et de pg (voir src/tracing.ts, importé en premier par main.ts).
 * L'échantillonnage suit OTEL_TRACES_SAMPLER / OTEL_TRACES_SAMPLER_ARG (par défaut : tout, en respectant le parent).
 */
export function startTracing(env: NodeJS.ProcessEnv = process.env): NodeTracerProvider | null {
  if (provider || !tracingEnabled(env)) return provider;
  if (env.OTEL_LOG_LEVEL === 'debug') diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.DEBUG);

  provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      'service.name': env.OTEL_SERVICE_NAME || 'sysmaster-api',
      'service.version': env.APP_VERSION || 'dev',
      'deployment.environment.name': env.APP_ENV || env.NODE_ENV || 'development',
    }),
    // L'ordre compte : le masquage s'applique avant que le lot ne parte vers le collecteur.
    spanProcessors: [new RedactingSpanProcessor(), new BatchSpanProcessor(new OTLPTraceExporter())],
  });
  provider.register();

  registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => isIgnoredIncoming(req.url),
        // Le client HTTP de Node ne sert qu'à des appels sortants mineurs ; fetch (undici) est tracé à part.
        requireParentforOutgoingSpans: true,
      }),
      new ExpressInstrumentation(),
      new NestInstrumentation(),
      new PgInstrumentation({ enhancedDatabaseReporting: false, requireParentSpan: true }),
      new UndiciInstrumentation({ requireParentforSpans: true }),
    ],
  });
  return provider;
}

/** Vide les spans en attente (appelé à l'arrêt de l'application). */
export async function shutdownTracing(): Promise<void> {
  const current = provider;
  provider = null;
  await current?.shutdown();
}
