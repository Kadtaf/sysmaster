import { webUrl } from './web-url';

/**
 * Adresse publique où l'on vérifie un certificat : {base}/verify/{numéro}, imprimée dans le PDF et
 * encodée dans le QR code. SYSMASTER_PUBLIC_URL, à défaut PUBLIC_WEB_URL (déploiements existants).
 *
 * En production, une adresse que personne ne peut ouvrir rendrait le certificat invérifiable à vie
 * (le papier ne change plus) : HTTPS obligatoire, ni localhost, ni réseau privé, ni domaine d'exemple.
 * Hors production, localhost reste permis.
 */
export interface PublicUrl {
  /** Sans barre finale. Vide si l'adresse n'est pas une URL. */
  base: string;
  /** Pourquoi l'adresse est refusée ; null si elle convient. */
  problem: string | null;
}

/** Domaines réservés aux exemples et aux tests (RFC 2606, RFC 6761), et gabarits de documentation. */
const FICTITIOUS_SUFFIXES = ['.localhost', '.local', '.test', '.example', '.invalid', '.internal', '.lan', '.home.arpa'];
const FICTITIOUS_HOSTS = new Set(['localhost', 'example.com', 'example.net', 'example.org', 'votre-domaine.fr', 'your-domain.com', 'mon-domaine.fr']);

function privateOrLoopback(host: string): boolean {
  if (host === '[::1]' || host === '::1' || host === '0.0.0.0') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

export function publicUrlProblem(raw: string, production: boolean): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return `« ${raw} » n'est pas une adresse valide.`;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'L’adresse publique doit commencer par https://.';
  if (url.search || url.hash) return 'L’adresse publique ne doit contenir ni « ? » ni « # ».';
  if (!production) return null;
  if (url.protocol !== 'https:') return 'En production, l’adresse publique doit être en HTTPS.';
  const host = url.hostname.toLowerCase();
  if (FICTITIOUS_HOSTS.has(host) || FICTITIOUS_SUFFIXES.some((s) => host.endsWith(s)) || host.endsWith('.example.com')) {
    return `En production, « ${host} » n'est pas un domaine public réel.`;
  }
  if (privateOrLoopback(host)) return `En production, « ${host} » n'est pas joignable depuis Internet.`;
  if (!host.includes('.')) return `En production, « ${host} » n'est pas un nom de domaine public.`;
  return null;
}

export function certificatePublicUrl(env: NodeJS.ProcessEnv = process.env): PublicUrl {
  const raw = (env.SYSMASTER_PUBLIC_URL?.trim() || webUrl(env)).replace(/\/+$/, '');
  const problem = publicUrlProblem(raw, env.NODE_ENV === 'production');
  return { base: problem && !URL.canParse(raw) ? '' : raw, problem };
}

/** Lien de vérification d'un certificat. */
export function verifyUrl(base: string, serial: string): string {
  return `${base}/verify/${encodeURIComponent(serial)}`;
}
