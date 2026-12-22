import { EXACT_EN, PATTERNS_EN } from './messages-en';

export type ApiLocale = 'fr' | 'en';

/**
 * Langue de la réponse d'après l'en-tête Accept-Language : la première langue prise en charge,
 * dans l'ordre des préférences (q). Sans en-tête ou sans langue connue : le français.
 */
export function requestLocale(header: string | string[] | undefined): ApiLocale {
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value) return 'fr';
  const ranked = value
    .split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { lang: tag.split('-')[0], q: q ? Number(q.slice(2)) : 1, i };
    })
    .filter((x) => x.q > 0 && !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const { lang } of ranked) if (lang === 'fr' || lang === 'en') return lang;
  return 'fr';
}

/** Traduit un message de l'API ; un message inconnu est rendu tel quel (en français). */
export function translateMessage(message: string, locale: ApiLocale): string {
  if (locale === 'fr') return message;
  const exact = EXACT_EN[message];
  if (exact !== undefined) return exact;
  for (const [pattern, render] of PATTERNS_EN) {
    const m = pattern.exec(message);
    if (m) return render(...m.slice(1));
  }
  return message;
}

/** Champs dont la valeur est un message à traduire ; tous les autres (contenus, noms…) restent intacts. */
const MESSAGE_KEYS = new Set(['message', 'error', 'reasons', 'reason', 'blocker', 'replyBlocker', 'joinBlocker', 'hiddenReason']);
const MAX_DEPTH = 8;

/**
 * Copie d'un corps de réponse dont les messages sont traduits. Seuls les champs de MESSAGE_KEYS
 * (chaîne ou liste de chaînes), à toute profondeur, sont concernés : un titre de cours ou un message
 * du forum n'est jamais réécrit, même s'il ressemblait à un message de l'API.
 */
export function localizeBody<T>(body: T, locale: ApiLocale): T {
  if (locale === 'fr') return body;
  return walk(body, false, 0) as T;
}

function walk(value: unknown, isMessage: boolean, depth: number): unknown {
  if (typeof value === 'string') return isMessage ? translateMessage(value, 'en') : value;
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => walk(v, isMessage, depth + 1));
  if (Object.getPrototypeOf(value) !== Object.prototype) return value; // Date, Buffer, flux : tels quels
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = walk(v, MESSAGE_KEYS.has(k), depth + 1);
  return out;
}
