import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { CERTIFICATE_LOCALES, CERTIFICATE_PAPERS, certificationTier, type Difficulty } from '@sysmaster/contracts';
import type { CertificatePdfInput } from '../application/certification-ports';
import {
  type Block, CONTENT_MARGIN, layoutCertificate, loadFonts, type Measure, PALETTES, PAPER_SIZES, printable, renderCertificatePdf, wrap, wrapUrl,
} from './certificate-pdf';
import { CERTIFICATE_TEXTS } from './certificate-pdf.texts';

type PdfCertificate = CertificatePdfInput['certificate'];
const cert = (level: Difficulty = 'intermediate', over: Partial<PdfCertificate> = {}): PdfCertificate => ({
  serial: 'SM-2026-ABCD-1234',
  holderName: 'Zoë Łukasiewicz-Ñúñez',
  holderNamePublic: true,
  evaluation: { passScore: 70, labs: [], labsSigned: true },
  framework: null,
  certification: { code: 'LINUX-ADMIN', title: 'Linux Administrator', level, tier: certificationTier(level), description: '' },
  issuedAt: '2026-11-20T10:00:00.000Z',
  expiresAt: '2029-11-20T10:00:00.000Z',
  status: 'valid',
  revokedAt: null,
  revokeReason: null,
  signatureValid: true,
  signatureFormat: 'SM-CERT-v2',
  signatureKeyId: 'ed25519:0123456789abcdef',
  ...over,
});

const input = (over: Partial<CertificatePdfInput> = {}): CertificatePdfInput => ({
  certificate: cert(),
  description: 'Administration Linux : shell, systemd, stockage, réseau, sécurité.',
  withLabs: true,
  verifyUrl: 'https://sysmaster.test/verify/SM-2026-ABCD-1234',
  locale: 'fr',
  paper: 'a4',
  ...over,
});

type TextBlock = Extract<Block, { kind: 'text' }>;
let measure: Measure;
beforeAll(async () => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const { regular, bold } = await loadFonts();
  const [f, b] = await Promise.all([doc.embedFont(regular), doc.embedFont(bold)]);
  measure = { width: (s, size, isBold) => (isBold ? b : f).widthOfTextAtSize(s, size) };
});

const texts = (blocks: Block[]) => blocks.filter((b): b is TextBlock => b.kind === 'text');
const role = (blocks: Block[], r: string) => texts(blocks).filter((b) => b.role === r).map((b) => b.text);
/** Boîte d'un texte : de la ligne des jambages à celle des capitales (proportions de DejaVu). */
const box = (b: Block) =>
  b.kind === 'text'
    ? { x1: b.x, x2: b.x + measure.width(b.text, b.size, b.bold), y1: b.y - 0.24 * b.size, y2: b.y + 0.76 * b.size }
    : b.kind === 'qr'
      ? { x1: b.x, x2: b.x + b.size, y1: b.y, y2: b.y + b.size }
      : null;
const overlap = (a: NonNullable<ReturnType<typeof box>>, b: NonNullable<ReturnType<typeof box>>) =>
  a.x1 < b.x2 - 0.01 && b.x1 < a.x2 - 0.01 && a.y1 < b.y2 - 0.01 && b.y1 < a.y2 - 0.01;

/** Aucun texte hors du cadre, aucun texte sur un autre texte ni sur le QR code. */
function expectClean(i: CertificatePdfInput) {
  const layout = layoutCertificate(i, measure);
  const [w, h] = PAPER_SIZES[i.paper];
  expect([layout.width, layout.height]).toEqual([w, h]);
  const boxes = layout.blocks.filter((b) => (b.kind === 'text' && b.role !== 'seal') || b.kind === 'qr').map((b) => ({ b, r: box(b)! }));
  for (const { b, r } of boxes) {
    const what = b.kind === 'text' ? `${b.role} « ${b.text} »` : b.kind;
    expect({ what, inside: r.x1 >= CONTENT_MARGIN && r.x2 <= w - CONTENT_MARGIN && r.y1 >= CONTENT_MARGIN && r.y2 <= h - CONTENT_MARGIN }).toEqual({ what, inside: true });
  }
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a + 1; b < boxes.length; b++) {
      const pair = [boxes[a].b, boxes[b].b].map((x) => (x.kind === 'text' ? `${x.role} « ${x.text} »` : x.kind)).join(' / ');
      expect({ pair, overlap: overlap(boxes[a].r, boxes[b].r) }).toEqual({ pair, overlap: false });
    }
  }
  return layout;
}

describe('certificat PDF : mise en page', () => {
  const combos = CERTIFICATE_LOCALES.flatMap((locale) => CERTIFICATE_PAPERS.flatMap((paper) => (['beginner', 'advanced', 'expert'] as const).map((level) => [locale, paper, level] as const)));

  it.each(combos)('%s, %s, %s : dans les marges, sans chevauchement', (locale, paper, level) => {
    expectClean(input({ locale, paper, certificate: cert(level) }));
  });

  it.each(CERTIFICATE_PAPERS)('%s : textes très longs (nom, intitulé, description, adresse) repliés sans déborder', (paper) => {
    const layout = expectClean(input({
      paper,
      locale: 'en',
      certificate: cert('expert', {
        holderName: 'Maria-Fernanda Alejandra de los Ángeles Rodríguez-Villanueva y Castillo-Montenegro de la Santísima Trinidad Ñúñez',
        certification: { code: 'SYSMASTER-EXPERT', title: 'SysMaster Cross-Platform Infrastructure and Security Operations Expert', level: 'expert', tier: 'expert', description: '' },
        expiresAt: null,
      }),
      description: 'High availability, performance tuning, kernel and service hardening, configuration management, automation at scale, observability, incident response and capacity planning across Linux, Windows and network estates.',
      verifyUrl: 'https://certificates.sysmaster-training-platform.example.com/verify/SM-2026-WINTEC-TCS2M9',
    }));
    expect(role(layout.blocks, 'holder').length).toBeLessThanOrEqual(2);
    expect(role(layout.blocks, 'title').length).toBeLessThanOrEqual(2);
    expect(role(layout.blocks, 'skills').length).toBeLessThanOrEqual(2);
    // L'adresse est entière, sur plusieurs lignes : on peut la recopier.
    expect(role(layout.blocks, 'verifyUrl').join('')).toBe('https://certificates.sysmaster-training-platform.example.com/verify/SM-2026-WINTEC-TCS2M9');
    expect(role(layout.blocks, 'detailValue')).toContain('no expiry date');
  });

  it('les quinze éléments exigés du certificat sont présents (en français)', () => {
    const { blocks } = layoutCertificate(input(), measure);
    expect(role(blocks, 'platform')).toEqual(['SysMaster']);
    expect(role(blocks, 'kicker')).toEqual(['CERTIFICAT DE RÉUSSITE']);
    expect(role(blocks, 'title')).toEqual(['Linux Administrator']);
    expect(role(blocks, 'level')).toEqual(['Niveau Professional  ·  LINUX-ADMIN']);
    expect(role(blocks, 'tier')).toEqual(['PROFESSIONAL']);
    expect(role(blocks, 'holder')).toEqual(['Zoë Łukasiewicz-Ñúñez']);
    expect(role(blocks, 'skillsLabel')).toEqual(['Compétences évaluées : ']);
    expect(role(blocks, 'skills').join(' ')).toBe('Administration Linux : shell, systemd, stockage, réseau, sécurité.');
    expect(role(blocks, 'detailLabel')).toEqual(['Délivré le', 'Valable jusqu’au', 'Identifiant', 'Organisme émetteur', 'Clé de signature']);
    expect(role(blocks, 'detailValue')).toEqual(expect.arrayContaining(['20 novembre 2026', '20 novembre 2029', 'SM-2026-ABCD-1234', 'ed25519:0123456789abcdef']));
    expect(role(blocks, 'detailValue').join(' ')).toContain('SysMaster, plateforme de formation');
    expect(blocks.filter((b) => b.kind === 'qr')).toEqual([expect.objectContaining({ data: 'https://sysmaster.test/verify/SM-2026-ABCD-1234' })]);
    expect(role(blocks, 'verifyUrl').join('')).toBe('https://sysmaster.test/verify/SM-2026-ABCD-1234');
    expect(blocks.filter((b) => b.kind === 'hexagon')).toHaveLength(2);
    expect(role(blocks, 'seal')).toEqual(['SYSMASTER', 'SM', 'PROFESSIONAL']);
    expect(role(blocks, 'privateNotice').join(' ')).toContain('ni un diplôme d’État');
    expect(role(blocks, 'copyNotice').join(' ')).toContain('seule la page de vérification fait foi');
  });

  it('en anglais : textes, dates à l’américaine, aucun reste de français', () => {
    const { blocks } = layoutCertificate(input({ locale: 'en', description: 'Linux administration: shell, systemd, storage, networking, security.' }), measure);
    expect(role(blocks, 'kicker')).toEqual(['CERTIFICATE OF ACHIEVEMENT']);
    expect(role(blocks, 'level')).toEqual(['Professional level  ·  LINUX-ADMIN']);
    expect(role(blocks, 'detailValue')).toEqual(expect.arrayContaining(['November 20, 2026', 'November 20, 2029']));
    expect(role(blocks, 'privateNotice').join(' ')).toContain('not a state diploma');
    const all = texts(blocks).map((b) => b.text).join(' ');
    for (const fr of ['Délivré', 'décerné', 'Niveau', 'Valable', 'Vérifier', 'novembre']) expect(all).not.toContain(fr);
  });

  it('même identifiant, même QR code dans les deux langues et sur les deux papiers', () => {
    const qrs = CERTIFICATE_LOCALES.flatMap((locale) => CERTIFICATE_PAPERS.map((paper) => layoutCertificate(input({ locale, paper }), measure)))
      .map(({ blocks }) => [role(blocks, 'detailValue').find((v) => v.startsWith('SM-')), blocks.find((b) => b.kind === 'qr')]);
    for (const [serial, qr] of qrs) {
      expect(serial).toBe('SM-2026-ABCD-1234');
      expect(qr).toMatchObject({ data: 'https://sysmaster.test/verify/SM-2026-ABCD-1234' });
    }
  });

  it('niveaux : débutant → Foundation, avancé → Professional, expert → Expert, chacun avec ses couleurs', () => {
    for (const [level, tier, badge] of [['beginner', 'foundation', 'FOUNDATION'], ['intermediate', 'professional', 'PROFESSIONAL'], ['advanced', 'professional', 'PROFESSIONAL'], ['expert', 'expert', 'EXPERT']] as const) {
      const { blocks, tier: got } = layoutCertificate(input({ certificate: cert(level) }), measure);
      expect(got).toBe(tier);
      expect(role(blocks, 'tier')).toEqual([badge]);
      // Le niveau est écrit en toutes lettres, pas seulement porté par la couleur.
      expect(role(blocks, 'level')[0]).toContain(CERTIFICATE_TEXTS.fr.tier[tier]);
      expect(blocks[0]).toMatchObject({ kind: 'rect', stroke: PALETTES[tier].accent });
    }
  });

  it('mention adaptée quand la certification n’exige aucun lab', () => {
    const { blocks } = layoutCertificate(input({ withLabs: false }), measure);
    expect(role(blocks, 'statement').join(' ')).toBe(CERTIFICATE_TEXTS.fr.statementExamOnly);
  });

  it('sans clé connue (ancien certificat) : pas de ligne « clé de signature »', () => {
    const { blocks } = layoutCertificate(input({ certificate: cert('intermediate', { signatureKeyId: null }) }), measure);
    expect(role(blocks, 'detailLabel')).not.toContain('Clé de signature');
  });

  it('le texte est en bleu ou gris foncé : contraste d’au moins 4,5:1 sur blanc', () => {
    const lum = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    for (const level of ['beginner', 'intermediate', 'expert'] as const) {
      for (const b of texts(layoutCertificate(input({ certificate: cert(level) }), measure).blocks)) {
        if (b.role === 'tier') continue; // blanc sur le fond bleu foncé du badge
        const { red, green, blue } = b.color as unknown as { red: number; green: number; blue: number };
        const l = 0.2126 * lum(red) + 0.7152 * lum(green) + 0.0722 * lum(blue);
        expect({ role: b.role, ok: 1.05 / (l + 0.05) >= 4.5 }).toEqual({ role: b.role, ok: true });
      }
    }
  });
});

describe('certificat PDF : textes traduits', () => {
  it('chaque langue a tous les textes, non vides', () => {
    const keys = Object.keys(CERTIFICATE_TEXTS.fr).sort();
    for (const locale of CERTIFICATE_LOCALES) {
      const t = CERTIFICATE_TEXTS[locale] as unknown as Record<string, unknown>;
      expect(Object.keys(t).sort()).toEqual(keys);
      for (const k of keys) {
        const v = t[k];
        if (typeof v === 'string') expect(v.trim()).not.toBe('');
      }
    }
  });
});

describe('wrap', () => {
  const chars = (s: string) => s.length;
  it('coupe aux espaces, puis à l’intérieur d’un mot trop long', () => {
    expect(wrap('un deux trois quatre', chars, 9, 5)).toEqual(['un deux', 'trois', 'quatre']);
    expect(wrap('abcdefghij', chars, 4, 5)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('au-delà du nombre de lignes, termine par « … » sans dépasser', () => {
    const lines = wrap('un deux trois quatre cinq six', chars, 9, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    expect(lines[1].length).toBeLessThanOrEqual(9);
  });
  it('première ligne plus courte (étiquette devant)', () => {
    expect(wrap('aa bb cc dd', chars, 8, 3, 5)).toEqual(['aa bb', 'cc dd']);
  });
});

describe('wrapUrl', () => {
  const chars = (s: string) => s.length;
  it('coupe après une barre oblique, sans rien perdre', () => {
    const url = 'https://sysmaster.example.com/verify/SM-2026-WINTEC-TCS2M9';
    const lines = wrapUrl(url, chars, 36);
    expect(lines.join('')).toBe(url);
    expect(lines[0]).toBe('https://sysmaster.example.com/');
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(36);
  });
  it('un morceau plus long qu’une ligne est coupé caractère par caractère', () => {
    expect(wrapUrl('https://abcdefghijkl', chars, 8)).toEqual(['https://', 'abcdefgh', 'ijkl']);
  });
});

describe('certificat PDF : fichier', () => {
  it('A4 paysage, métadonnées du certificat, langue, dates fixes', async () => {
    const bytes = await renderCertificatePdf(input());
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([842, 595]);
    expect(doc.getTitle()).toBe('Certificat Linux Administrator — Zoë Łukasiewicz-Ñúñez');
    expect(doc.getSubject()).toBe('Certificat SM-2026-ABCD-1234');
    expect(doc.getKeywords()).toContain('Professional');
    expect((doc.catalog.get(PDFName.of('Lang')) as PDFString).decodeText()).toBe('fr-FR');
    expect(doc.getCreationDate()?.toISOString()).toBe('2026-11-20T10:00:00.000Z');
    // Polices réduites aux caractères utilisés : le fichier reste léger.
    expect(bytes.length).toBeLessThan(150_000);
  });

  it('US Letter en anglais : 11 × 8,5 pouces, métadonnées en anglais', async () => {
    const doc = await PDFDocument.load(await renderCertificatePdf(input({ locale: 'en', paper: 'letter' })));
    const { width, height } = doc.getPage(0).getSize();
    expect([width, height]).toEqual([792, 612]);
    expect(doc.getTitle()).toBe('Certificate Linux Administrator — Zoë Łukasiewicz-Ñúñez');
    expect(doc.getSubject()).toBe('Certificate SM-2026-ABCD-1234');
    expect((doc.catalog.get(PDFName.of('Lang')) as PDFString).decodeText()).toBe('en-US');
  });

  it('avec un logo PNG : dessiné dans l’en-tête à la place du nom', async () => {
    // PNG 1 × 1 valide.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const bytes = await renderCertificatePdf(input(), png);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    const layout = layoutCertificate(input(), measure, (s) => s, { width: 300, height: 60 });
    expect(role(layout.blocks, 'platform')).toEqual([]);
    expect(layout.blocks.find((b) => b.kind === 'logo')).toMatchObject({ width: 150, height: 30 });
  });

  it('caractères absents de la police : sans accent si possible, sinon « ? »', () => {
    const latinOnly = (cp: number) => cp < 0x80;
    expect(printable('Zoë Núñez', latinOnly)).toBe('Zoe Nunez');
    expect(printable('李 Lee', latinOnly)).toBe('? Lee');
    expect(printable('Zoë', () => true)).toBe('Zoë');
  });
});
