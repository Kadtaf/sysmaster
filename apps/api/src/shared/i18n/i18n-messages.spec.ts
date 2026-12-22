import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { EXACT_EN } from './messages-en';
import { localizeBody, requestLocale, translateMessage } from './localize';

const SRC = resolve(__dirname, '../..');
const CONTRACTS = resolve(__dirname, '../../../../../packages/contracts/src');

/**
 * Hors périmètre : la sortie des terminaux simulés des labs, qui imite de vrais outils, et les textes
 * envoyés au modèle (consignes de l'IA), qui ne partent jamais dans une réponse.
 */
const EXCLUDED = ['modules/labs/domain/', 'ai-deduction'];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [p] : [];
  });
}

const STR = String.raw`(['\`])((?:\\.|(?!\1).)*)\1`;
const SOURCES: { re: RegExp; frenchOnly: boolean; domainOnly?: boolean; prefix?: string }[] = [
  { re: new RegExp(String.raw`new \w+Exception\(\s*` + STR, 'gs'), frenchOnly: false },
  { re: new RegExp(String.raw`\b(?:message|error|blocker|reason):\s*` + STR, 'g'), frenchOnly: true },
  { re: new RegExp(String.raw`reasons\.push\(\s*` + STR, 'g'), frenchOnly: true },
  { re: new RegExp(String.raw`return\s+` + STR + ';', 'g'), frenchOnly: true, domainOnly: true },
  // Règles de publication de l'atelier éditorial : need('champ', valeur, '…'), push('champ', '…'), add('…') d'une question de quiz.
  { re: new RegExp(String.raw`\bneed\('\w+',\s*[^,]+,\s*` + STR, 'g'), frenchOnly: true, domainOnly: true },
  { re: new RegExp(String.raw`\bpush\('\w+',\s*` + STR, 'g'), frenchOnly: true, domainOnly: true },
  { re: new RegExp(String.raw`\badd\(\s*` + STR, 'g'), frenchOnly: true, domainOnly: true, prefix: 'Question 7 : ' },
];
const FRENCH = /[éèàùâêîôûçœ’«]|\b(le|la|les|un|une|des|du|est|pas|vous|votre)\b/i;

/** Messages des règles et des exceptions, tels qu'ils partent dans les réponses (valeurs remplacées par 7). */
function apiMessages(): { message: string; file: string }[] {
  const out: { message: string; file: string }[] = [];
  for (const file of files(SRC)) {
    const rel = relative(SRC, file);
    if (EXCLUDED.some((e) => rel.includes(e))) continue;
    const text = readFileSync(file, 'utf8');
    for (const s of SOURCES) {
      if (s.domainOnly && !rel.includes('/domain/')) continue;
      for (const m of text.matchAll(s.re)) {
        const raw = m[2];
        if (raw.length < 4 || (s.frenchOnly && !FRENCH.test(raw))) continue;
        out.push({ message: (s.prefix ?? '') + raw.replace(/\\'/g, "'").replace(/\$\{[^}]*\}/g, '7'), file: rel });
      }
    }
  }
  return out;
}

function contractMessages(): string[] {
  const re = /(?:message|error):\s*'([^'\n]+)'|\.(?:min|max|regex|email|url|refine|length|nonempty)\([^)\n]*'([^'\n]+)'/g;
  return files(CONTRACTS).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(re)].map((m) => m[1] ?? m[2]));
}

describe('messages de l’API en anglais', () => {
  it('chaque message destiné aux apprenants a sa traduction', () => {
    const found = apiMessages();
    expect(found.length).toBeGreaterThan(150); // le relevé lui-même fonctionne
    const missing = found.filter(({ message }) => translateMessage(message, 'en') === message).map((m) => `${m.file} : ${m.message}`);
    expect(missing).toEqual([]);
  });

  it('chaque message de validation des contrats a sa traduction', () => {
    const missing = contractMessages().filter((m) => translateMessage(m, 'en') === m);
    expect(missing).toEqual([]);
  });

  it('aucune traduction vide ni restée en français', () => {
    for (const [fr, en] of Object.entries(EXACT_EN)) {
      expect(en.trim()).not.toBe('');
      expect(en).not.toBe(fr);
      expect(en).not.toMatch(/[éèàùç«»]/);
    }
  });
});

describe('requestLocale', () => {
  it.each([
    [undefined, 'fr'],
    ['', 'fr'],
    ['en', 'en'],
    ['en-GB,en;q=0.9', 'en'],
    ['fr-FR,fr;q=0.9,en;q=0.8', 'fr'],
    ['de-DE,en;q=0.5', 'en'],
    ['de-DE', 'fr'],
    ['fr;q=0.3,en;q=0.7', 'en'],
    ['en;q=0,fr', 'fr'],
    [['en-US', 'fr'], 'en'],
  ] as const)('%p → %s', (header, expected) => {
    expect(requestLocale(header as string | string[] | undefined)).toBe(expected);
  });
});

describe('translateMessage', () => {
  it('garde le français demandé ou inconnu', () => {
    expect(translateMessage('Lab introuvable', 'fr')).toBe('Lab introuvable');
    expect(translateMessage('Un message que personne n’a traduit', 'en')).toBe('Un message que personne n’a traduit');
  });

  it('reprend les valeurs des messages variables', () => {
    expect(translateMessage('Trop de requêtes. Réessayez dans 42 s.', 'en')).toBe('Too many requests. Try again in 42 s.');
    expect(translateMessage('Ce pack d’exercices n’est pas en vente.', 'en')).toBe('This exercise pack is not for sale.');
    expect(translateMessage('Le solde versable n’atteint pas le minimum (50,00 €).', 'en')).toBe('The payable balance has not reached the minimum (€50.00).');
    expect(translateMessage('Vous avez fait 30 demandes à l’IA en 24 heures, le maximum de votre offre. Réessayez plus tard.', 'en')).toBe(
      'You have made 30 AI requests in 24 hours, the maximum for your plan. Try again later.',
    );
    expect(
      translateMessage('Vous avez fait 30 demandes à l’IA en 24 heures, le maximum de votre offre. Réessayez plus tard ou passez à une offre supérieure.', 'en'),
    ).toBe('You have made 30 AI requests in 24 hours, the maximum for your plan. Try again later or upgrade your plan.');
  });

  it('traduit les règles de publication de l’atelier éditorial et la calibration', () => {
    expect(translateMessage('Question 2 : aucune bonne réponse cochée.', 'en')).toBe('Question 2: no right answer ticked.');
    expect(translateMessage('Le niveau de la fiche (faible) est inférieur à son risque le plus grave (élevé).', 'en')).toBe(
      'The sheet’s level (low) is lower than its most serious risk (high).',
    );
    expect(translateMessage('« leçon 3 du module 2 » n’a pas de contenu.', 'en')).toBe('“lesson 3 of module 2” has no content.');
    expect(translateMessage('Aucun(e) cause de diagnostic publié(e) « psu ».', 'en')).toBe('No published diagnostic cause “psu”.');
    expect(translateMessage('Résout 42 % des problèmes confirmés, pour 20 % attendus d’après son a priori.', 'en')).toBe(
      'Solves 42% of confirmed problems, against 20% expected from its prior.',
    );
    expect(
      translateMessage('Sur une vraie machine, la démarche de référence ne répare pas tout : « nginx démarré » échoue encore. Étapes en erreur : 2 (code 1 : boom).', 'en'),
    ).toBe('On a real machine, the reference walkthrough does not repair everything: “nginx démarré” still fails. Failing steps: 2 (code 1: boom).');
  });
});

describe('localizeBody', () => {
  it('traduit les champs de message, à toute profondeur, et rien d’autre', () => {
    const body = {
      statusCode: 400,
      message: 'Données invalides',
      issues: [{ field: 'title', message: 'Un titre de 10 caractères au moins, qui résume le problème.' }],
      reasons: ['Vous détenez déjà cette certification, toujours valide.'],
      title: 'Lab introuvable',
      groups: [{ name: 'Linux', joinBlocker: 'Ce groupe est complet.' }],
      when: new Date(0),
    };
    expect(localizeBody(body, 'en')).toEqual({
      statusCode: 400,
      message: 'Invalid data',
      issues: [{ field: 'title', message: 'A title of at least 10 characters that sums up the problem.' }],
      reasons: ['You already hold this certification, and it is still valid.'],
      title: 'Lab introuvable',
      groups: [{ name: 'Linux', joinBlocker: 'This group is full.' }],
      when: new Date(0),
    });
  });

  it('rend le corps intact en français', () => {
    const body = { message: 'Lab introuvable' };
    expect(localizeBody(body, 'fr')).toBe(body);
  });
});
