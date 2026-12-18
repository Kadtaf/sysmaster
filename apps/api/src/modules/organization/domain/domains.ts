/**
 * Domaines vérifiés d'une organisation (docs/08 « Licences d'organisation »). Pur : ni base, ni DNS.
 *
 * Pourquoi une preuve DNS : déclarer « ecole.fr » ouvrirait l'organisation à toutes les adresses de ce
 * domaine. Seul qui contrôle le DNS du domaine peut y publier l'enregistrement TXT attendu.
 */
import { randomBytes } from 'node:crypto';
import { DOMAIN_TXT_PREFIX } from '@sysmaster/contracts';

/**
 * Messageries ouvertes à tous : n'importe qui y crée une adresse, elles ne désignent donc aucune
 * structure. Liste volontairement large (France et international) ; un oubli reste protégé par la
 * preuve DNS, que seul le fournisseur de messagerie pourrait publier.
 */
const PUBLIC_MAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'outlook.fr', 'hotmail.com', 'hotmail.fr', 'live.com', 'live.fr', 'msn.com',
  'yahoo.com', 'yahoo.fr', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'aol.fr', 'proton.me', 'protonmail.com',
  'pm.me', 'gmx.com', 'gmx.fr', 'gmx.de', 'gmx.net', 'mail.com', 'zoho.com', 'yandex.com', 'yandex.ru', 'mail.ru', 'tutanota.com',
  'tuta.io', 'fastmail.com', 'orange.fr', 'wanadoo.fr', 'free.fr', 'sfr.fr', 'neuf.fr', 'laposte.net', 'bbox.fr', 'numericable.fr',
  'club-internet.fr', 'aliceadsl.fr', 'web.de', 't-online.de', 'libero.it', 'qq.com', '163.com', '126.com',
]);

export function isPublicMailDomain(domain: string): boolean {
  return PUBLIC_MAIL_DOMAINS.has(domain.toLowerCase());
}

/** Domaine d'une adresse e-mail, en minuscules ; null si l'adresse est mal formée. */
export function emailDomain(email: string): string | null {
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  return email.slice(at + 1).toLowerCase();
}

export function newVerificationToken(): string {
  return randomBytes(18).toString('base64url');
}

/** Enregistrement à publier : _sysmaster-verification.<domaine> TXT "sysmaster-verification=<jeton>". */
export function verificationRecord(domain: string, token: string): { txtName: string; txtValue: string } {
  return { txtName: `${DOMAIN_TXT_PREFIX}.${domain}`, txtValue: `sysmaster-verification=${token}` };
}

/**
 * Le domaine est prouvé si l'un des TXT publiés porte la valeur attendue. Un TXT long peut être
 * découpé en morceaux de 255 caractères : resolveTxt les rend séparés, on les recolle.
 */
export function recordMatches(records: string[][], expected: string): boolean {
  return records.some((chunks) => chunks.join('').trim() === expected);
}

/**
 * Pourquoi une personne ne peut pas rejoindre par son domaine, ou null.
 * Une adresse non vérifiée par Keycloak ne prouve rien : n'importe qui peut saisir « x@ecole.fr ».
 */
export function domainJoinBlocker(o: {
  emailVerified: boolean;
  viaSso: boolean;
  autoJoin: boolean;
  licenceActive: boolean;
  alreadyMember: boolean;
  seatsLeft: number;
}): string | null {
  if (o.alreadyMember) return 'Vous êtes déjà membre de cette organisation.';
  if (!o.emailVerified) return 'Votre adresse e-mail n’est pas vérifiée : confirmez-la avant de rejoindre une organisation.';
  if (!o.viaSso && !o.autoJoin) return 'Cette organisation n’accepte que les invitations, ou la connexion par son compte d’établissement.';
  if (!o.licenceActive) return 'La licence de cette organisation n’est pas en cours.';
  if (o.seatsLeft <= 0) return 'Il ne reste plus de siège libre : contactez un gestionnaire de votre organisation.';
  return null;
}

