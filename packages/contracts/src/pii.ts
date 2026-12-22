/**
 * Masquage des données personnelles et des secrets dans un texte que l'utilisateur n'a pas tapé
 * lui-même (texte lu sur une capture d'écran). Même liste que le service IA
 * (services/ai/app/guardrails/pii.py), qui masque de nouveau avant tout envoi au modèle :
 * ici, le but est que l'utilisateur voie le texte déjà nettoyé avant de l'envoyer.
 *
 * Restent visibles, comme côté IA : adresses IP, noms d'hôtes, chemins et comptes système,
 * indispensables au diagnostic et qui n'identifient pas une personne seule.
 */

export type PersonalDataKind =
  | 'private_key'
  | 'auth_header'
  | 'jwt'
  | 'api_key'
  | 'url_password'
  | 'assignment'
  | 'email'
  | 'iban'
  | 'card'
  | 'phone';

export interface MaskedText {
  text: string;
  /** Nombre de remplacements par nature ; absent quand rien n'a été masqué. */
  counts: Partial<Record<PersonalDataKind, number>>;
}

function luhn(digits: string): boolean {
  let total = 0;
  const parity = digits.length % 2;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[i]);
    if (i % 2 === parity) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    total += d;
  }
  return total % 10 === 0;
}

const SECRET_KEY = '(?:password|passwd|pwd|pass|secret|client_secret|token|api[_-]?key|access[_-]?key|mot[ _]de[ _]passe|mdp)';

// Ordre important : les blocs entiers d'abord, puis les jetons, puis les motifs génériques.
const RULES: [PersonalDataKind, RegExp, string | ((match: string, ...groups: string[]) => string)][] = [
  ['private_key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[clé privée masquée]'],
  ['auth_header', /\b(authorization\s*:\s*(?:bearer|basic|token)\s+)[^\s"']+/gi, '$1[jeton masqué]'],
  ['jwt', /\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/g, '[jeton masqué]'],
  [
    'api_key',
    /\b(?:sk-ant-[\w-]{10,}|sk-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|xox[abprs]-[\w-]{10,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|glpat-[\w-]{20,})/g,
    '[clé masquée]',
  ],
  // postgres://user:motdepasse@hôte → le mot de passe seul disparaît.
  ['url_password', /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi, '$1[masqué]@'],
  ['assignment', new RegExp(`(\\b${SECRET_KEY}\\b["']?\\s*[=:]\\s*)(?:"[^"\\n]*"|'[^'\\n]*'|[^\\s,;"']+)`, 'gi'), '$1[masqué]'],
  ['email', /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g, '[e-mail masqué]'],
  ['iban', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, '[IBAN masqué]'],
  [
    'card',
    /\b\d(?:[ -]?\d){12,18}\b/g,
    (m) => {
      const digits = m.replace(/\D/g, '');
      return digits.length >= 13 && digits.length <= 19 && luhn(digits) ? '[carte masquée]' : m;
    },
  ],
  ['phone', /(?<![\w.])(?:\+33 ?|0)[1-9](?:[ .-]?\d{2}){4}(?![\w.])/g, '[téléphone masqué]'],
];

export function maskPersonalData(input: string): MaskedText {
  const counts: MaskedText['counts'] = {};
  let text = input;
  for (const [kind, pattern, repl] of RULES) {
    let hits = 0;
    text = text.replace(pattern, (match: string, ...rest: unknown[]) => {
      // Après les groupes viennent la position (nombre) puis le texte entier : on s'arrête avant.
      const groups = rest.slice(0, rest.findIndex((x) => typeof x === 'number')).map((g) => (typeof g === 'string' ? g : ''));
      const out = typeof repl === 'function' ? repl(match, ...groups) : repl.replace(/\$(\d)/g, (_, n: string) => groups[Number(n) - 1] ?? '');
      if (out !== match) hits++; // un numéro qui échoue au test de Luhn reste tel quel
      return out;
    });
    if (hits) counts[kind] = hits;
  }
  return { text, counts };
}

const NAMES_EN: Record<PersonalDataKind, [string, string]> = {
  private_key: ['private key', 'private keys'],
  auth_header: ['token', 'tokens'],
  jwt: ['token', 'tokens'],
  api_key: ['API key', 'API keys'],
  url_password: ['password', 'passwords'],
  assignment: ['secret', 'secrets'],
  email: ['email address', 'email addresses'],
  iban: ['IBAN', 'IBANs'],
  card: ['card number', 'card numbers'],
  phone: ['phone number', 'phone numbers'],
};

/** « 2 e-mails, 1 mot de passe » : pour dire à l'utilisateur ce qui a été retiré (en français par défaut). */
export function describeMasked(counts: MaskedText['counts'], locale: 'fr' | 'en' = 'fr'): string {
  const names: Record<PersonalDataKind, [string, string]> = locale === 'en' ? NAMES_EN : {
    private_key: ['clé privée', 'clés privées'],
    auth_header: ['jeton', 'jetons'],
    jwt: ['jeton', 'jetons'],
    api_key: ['clé d’API', 'clés d’API'],
    url_password: ['mot de passe', 'mots de passe'],
    assignment: ['secret', 'secrets'],
    email: ['e-mail', 'e-mails'],
    iban: ['IBAN', 'IBAN'],
    card: ['numéro de carte', 'numéros de carte'],
    phone: ['numéro de téléphone', 'numéros de téléphone'],
  };
  const merged = new Map<string, [number, [string, string]]>();
  for (const [kind, n] of Object.entries(counts) as [PersonalDataKind, number][]) {
    const label = names[kind];
    const prev = merged.get(label[0]);
    merged.set(label[0], [(prev?.[0] ?? 0) + n, label]);
  }
  return [...merged.values()].map(([n, [one, many]]) => `${n} ${n > 1 ? many : one}`).join(', ');
}
