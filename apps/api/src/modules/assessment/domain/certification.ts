import type { CertificateStatus } from '@sysmaster/contracts';

/**
 * Règles des certifications. Pur : aucune base, aucun framework.
 * Une certification = examen théorique tiré au sort + labs pratiques réussis + prérequis (docs/03 §2.7).
 */

/** Délai de grâce après l'échéance : la latence du réseau ne doit pas faire perdre un examen. */
export const GRACE_SECONDS = 60;

export interface Held {
  serial: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export function certificateStatus(c: Held, now: Date): CertificateStatus {
  if (c.revokedAt) return 'revoked';
  if (c.expiresAt && c.expiresAt <= now) return 'expired';
  return 'valid';
}

export interface EligibilityInput {
  now: Date;
  /** Questions relues disponibles pour cette certification, et combien l'examen en tire. */
  bankSize: number;
  questionCount: number;
  labs: { slug: string; title: string; solved: boolean }[];
  /** Les labs ne comptent que réussis sans indice : on évalue la personne, pas l'aide reçue. */
  labsWithoutHints: boolean;
  prerequisites: { code: string; title: string; held: boolean }[];
  /** Certificat déjà détenu pour cette certification. */
  current: Held | null;
  lastFailureAt: Date | null;
  retryAfterHours: number;
}

export function eligibility(i: EligibilityInput): { eligible: boolean; reasons: string[]; nextAttemptAt: Date | null } {
  const reasons: string[] = [];
  if (i.bankSize < i.questionCount) reasons.push('L’examen n’est pas encore ouvert : sa banque de questions relues est en cours de constitution.');
  if (i.current && certificateStatus(i.current, i.now) === 'valid') reasons.push('Vous détenez déjà cette certification, toujours valide.');
  for (const p of i.prerequisites) if (!p.held) reasons.push(`Prérequis : obtenez d’abord la certification « ${p.title} ».`);
  for (const l of i.labs) if (!l.solved) reasons.push(i.labsWithoutHints ? `Lab pratique à réussir sans indice : « ${l.title} ».` : `Lab pratique à réussir : « ${l.title} ».`);
  let nextAttemptAt: Date | null = null;
  if (i.lastFailureAt) {
    const next = new Date(i.lastFailureAt.getTime() + i.retryAfterHours * 3_600_000);
    if (next > i.now) {
      nextAttemptAt = next;
      reasons.push(`Après un échec, une nouvelle tentative est possible à partir du ${next.toISOString().slice(0, 16).replace('T', ' à ')} (UTC) : prenez le temps de réviser.`);
    }
  }
  return { eligible: reasons.length === 0, reasons, nextAttemptAt };
}

export function isLate(deadlineAt: Date, now: Date): boolean {
  return now.getTime() > deadlineAt.getTime() + GRACE_SECONDS * 1000;
}

export function expiry(issuedAt: Date, validityMonths: number | null): Date | null {
  if (!validityMonths) return null;
  const d = new Date(issuedAt);
  d.setUTCMonth(d.getUTCMonth() + validityMonths);
  return d;
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans 0/O ni 1/I : lisible à la main

/** Numéro lisible : SM-2026-LINADM-7F3K9Q. `random` : 6 octets aléatoires. */
export function serialFor(code: string, issuedAt: Date, random: Uint8Array): string {
  const short = code.split('-').map((p) => p.slice(0, 3)).join('').slice(0, 8);
  const tail = [...random.slice(0, 6)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return `SM-${issuedAt.getUTCFullYear()}-${short}-${tail}`;
}

/**
 * Contenu signé d'un certificat. Toute modification (nom, dates, certification) invalide la signature.
 * Version en tête : un changement de format futur ne rendra pas les anciens certificats invérifiables.
 */
export function canonical(c: { serial: string; code: string; holderName: string; issuedAt: Date; expiresAt: Date | null }): string {
  return ['SM-CERT-v1', c.serial, c.code, c.holderName, c.issuedAt.toISOString(), c.expiresAt?.toISOString() ?? ''].join('|');
}

export const FORMAT_V1 = 'SM-CERT-v1';
export const FORMAT_V2 = 'SM-CERT-v2';
export type SignatureFormat = typeof FORMAT_V1 | typeof FORMAT_V2;

/** Contenu signé v2 : tout ce qui fonde le certificat, jusqu'à la clé qui le signe. */
export interface SignedContentV2 {
  keyId: string;
  id: string;
  serial: string;
  code: string;
  /** Version du référentiel de compétences évalué ; null tant qu'aucun référentiel n'est publié. */
  frameworkVersion: string | null;
  userId: string;
  holderName: string;
  issuedAt: Date;
  expiresAt: Date | null;
  examSessionId: string;
  score: number;
  passScore: number;
  /** Labs pratiques validés (slugs). */
  labs: string[];
}

/**
 * Sérialisation v2 : un tableau JSON à positions fixes. Contrairement à v1 (champs joints par « | »),
 * aucun champ ne peut se faire passer pour un autre, même si le nom contient un séparateur.
 * La clé est dans le contenu : une signature ne peut pas être attribuée à une autre clé.
 */
export function canonicalV2(c: SignedContentV2): string {
  return JSON.stringify([
    FORMAT_V2, c.keyId, c.id, c.serial, c.code, c.frameworkVersion, c.userId, c.holderName,
    c.issuedAt.toISOString(), c.expiresAt?.toISOString() ?? null, c.examSessionId, c.score, c.passScore, [...c.labs].sort(),
  ]);
}

/** Labs exigés tous réussis : sinon, aucun certificat (le lab a pu être retiré entre-temps). */
export function missingLabs(required: string[], solved: Set<string>): string[] {
  return required.filter((slug) => !solved.has(slug));
}

/**
 * Numéro de certificat plausible (après passage en majuscules) : lettres, chiffres et tirets.
 * Une saisie qui n'en est pas un est refusée sans interroger la base.
 */
export function isSerial(serial: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{4,47}$/.test(serial);
}

/** Nom ramené à une forme comparable : sans accents, casse, ponctuation ni espaces multiples. */
function comparableName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Le nom saisi par un tiers est-il celui du titulaire ? Accents, casse, ponctuation et ordre des
 * mots sont ignorés (« Jean-Pierre Dupont » = « dupont jean pierre ») ; rien d'autre.
 */
export function sameHolderName(given: string, holder: string): boolean {
  const words = (n: string) => comparableName(n).split(' ').filter(Boolean).sort().join(' ');
  const a = words(given);
  return a.length > 0 && a === words(holder);
}
