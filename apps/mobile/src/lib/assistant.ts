import type { AssistantSource, AssistantTurnDto, AssistantAnswer } from '@sysmaster/contracts';
import { ApiError, OfflineError, SignInRequiredError, TimeoutError } from './api';

/** L'assistant peut chercher, rédiger puis passer les garde-fous : on lui laisse plus de temps qu'à une lecture. */
export const ASSISTANT_TIMEOUT_MS = 90_000;

export const assistantLevels = [
  { value: 'beginner', label: 'Débutant' },
  { value: 'intermediate', label: 'Intermédiaire' },
  { value: 'advanced', label: 'Avancé' },
] as const;

export const assistantPlatforms = [
  { value: '', label: 'Indifférent' },
  { value: 'linux', label: 'Linux' },
  { value: 'windows', label: 'Windows' },
  { value: 'macos', label: 'macOS' },
  { value: 'network', label: 'Réseau' },
] as const;

export const agentLabel = (agent: string | null) => (agent === 'diagnostician' ? 'Diagnostic' : agent === 'tutor' ? 'Tuteur' : null);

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
export function failureMessage(e: unknown, what: 'assistant' | 'diagnostic'): string {
  if (e instanceof SignInRequiredError) return 'Connectez-vous depuis l’onglet Compte pour continuer.';
  if (e instanceof TimeoutError) {
    return what === 'assistant'
      ? 'L’assistant n’a pas répondu à temps. Votre question est peut-être enregistrée : retrouvez-la dans vos conversations, ou reposez-la.'
      : 'L’analyse n’a pas répondu à temps. Réessayez dans un instant.';
  }
  if (e instanceof OfflineError) return 'Pas de connexion : cette fonction a besoin du réseau.';
  if (e instanceof ApiError) return e.message;
  return 'Une erreur est survenue. Réessayez dans un instant.';
}
