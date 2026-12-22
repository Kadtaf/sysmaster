import type { AssistantSource, AssistantTurnDto, AssistantAnswer } from '@sysmaster/contracts';
import { fr, type Messages } from '../i18n/fr';
import { ApiError, OfflineError, SignInRequiredError, TimeoutError } from './api';

/** L'assistant peut chercher, rédiger puis passer les garde-fous : on lui laisse plus de temps qu'à une lecture. */
export const ASSISTANT_TIMEOUT_MS = 90_000;

export const ASSISTANT_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const ASSISTANT_PLATFORMS = ['', 'linux', 'windows', 'macos', 'network'] as const;

export const assistantLevels = (m: Messages['assistant'] = fr.assistant) => ASSISTANT_LEVELS.map((value) => ({ value, label: m.levels[value] }));

export const assistantPlatforms = (m: Messages['assistant'] = fr.assistant) =>
  ASSISTANT_PLATFORMS.map((value) => ({
    value,
    label: value === '' ? m.anyPlatform : value === 'network' ? m.network : value === 'macos' ? 'macOS' : value === 'linux' ? 'Linux' : 'Windows',
  }));

export const agentLabel = (agent: string | null, m: Messages['assistant'] = fr.assistant) =>
  agent === 'diagnostician' ? m.agentDiagnostic : agent === 'tutor' ? m.agentTutor : null;

export type SourceTarget = { kind: 'app'; route: `/commandes/${string}` } | { kind: 'web'; url: string } | null;

/**
 * Où mène une source : une fiche SysMaster s'ouvre dans l'application ; une documentation officielle
 * s'ouvre dans le navigateur, seulement si son adresse est en HTTPS (pas de schéma inattendu).
 */
export function sourceTarget(source: AssistantSource): SourceTarget {
  if (source.kind === 'kb_command' && source.slug && /^[a-z0-9][a-z0-9._-]*$/i.test(source.slug)) {
    return { kind: 'app', route: `/commandes/${source.slug}` };
  }
  if (source.kind === 'official_doc' && /^https:\/\/[^\s/]+/i.test(source.url)) return { kind: 'web', url: source.url };
  return null;
}

export interface Turn {
  /** Absent quand la réponse n'a pas pu être produite (assistant indisponible). */
  messageId: string | null;
  question: string;
  reply: AssistantAnswer | null;
  agent: string | null;
}

export const turnsFrom = (dto: AssistantTurnDto[]): Turn[] =>
  dto.map((t) => ({ messageId: t.reply ? t.messageId : null, question: t.question, reply: t.reply, agent: t.agent }));

/** Message à montrer quand une question ou une analyse échoue (quota, service indisponible, réseau). */
export function failureMessage(e: unknown, what: 'assistant' | 'diagnostic', m: Messages['errors'] = fr.errors): string {
  if (e instanceof SignInRequiredError) return m.signInToContinue;
  if (e instanceof TimeoutError) return what === 'assistant' ? m.assistantTimeout : m.analysisTimeout;
  if (e instanceof OfflineError) return m.needsNetwork;
  // Message de l'API : déjà dans la langue de l'application (Accept-Language).
  if (e instanceof ApiError) return e.message;
  return m.generic;
}
