import { readFile } from 'node:fs/promises';
import fontkit from '@pdf-lib/fontkit';
import { certificationTier, type CertificatePaper, type CertificationTier } from '@sysmaster/contracts';
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, type RGB } from 'pdf-lib';
import qrcode from 'qrcode-generator';
import { Injectable, Logger } from '@nestjs/common';
import { CertificateRenderer, type CertificatePdfInput } from '../application/certification-ports';
import { CERTIFICATE_TEXTS, certificateDate } from './certificate-pdf.texts';

/** Pages en paysage, en points PDF : A4 (Europe) et US Letter (États-Unis). */
export const PAPER_SIZES: Readonly<Record<CertificatePaper, readonly [number, number]>> = { a4: [841.89, 595.28], letter: [792, 612] };

/**
 * Couleurs par niveau : bleu profond et argent clair (Foundation), bleu nuit et argent (Professional),
 * bleu nuit et or discret (Expert). Le niveau est toujours écrit en toutes lettres : la couleur ne
 * le porte jamais seule. Le texte reste en bleu ou en gris foncé (contraste AA sur blanc) ;
 * l'argent et l'or ne servent qu'aux filets et au sceau.
 */
export const PALETTES: Readonly<Record<CertificationTier, { primary: RGB; accent: RGB }>> = {
  foundation: { primary: rgb(0.118, 0.227, 0.541), accent: rgb(0.753, 0.784, 0.831) },
  professional: { primary: rgb(0.059, 0.118, 0.239), accent: rgb(0.541, 0.588, 0.659) },
  expert: { primary: rgb(0.059, 0.118, 0.239), accent: rgb(0.659, 0.545, 0.333) },
};
/** Gris des textes secondaires : 7,6:1 sur blanc. */
export const MUTED = rgb(0.294, 0.333, 0.388);
const WHITE = rgb(1, 1, 1);
const QR_INK = rgb(0.06, 0.09, 0.16);

/** Aucun texte ne sort de ce cadre (marge depuis le bord de la page). */
export const CONTENT_MARGIN = 34;
const SIDE = 60;
/** Haut de la zone du bas (détails, sceau, QR code) : le corps reste au-dessus. */
const BOTTOM_TOP = 172;

export interface Measure {
  width(text: string, size: number, bold: boolean): number;
}

export type Block =
  | { kind: 'text'; role: string; text: string; x: number; y: number; size: number; bold: boolean; color: RGB }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; fill?: RGB; stroke?: RGB; strokeWidth?: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; thickness: number; color: RGB }
  | { kind: 'hexagon'; cx: number; cy: number; radius: number; stroke: RGB; strokeWidth: number }
  | { kind: 'qr'; data: string; x: number; y: number; size: number }
  | { kind: 'logo'; x: number; y: number; width: number; height: number };

export interface CertificateLayout {
  width: number;
  height: number;
  tier: CertificationTier;
  blocks: Block[];
}

/** Coupe un texte en lignes d'au plus maxWidth ; au-delà de maxLines, la dernière finit par « … ». */
export function wrap(text: string, widthOf: (s: string) => number, maxWidth: number, maxLines: number, firstMaxWidth = maxWidth): string[] {
  const limit = (i: number) => (i === 0 ? firstMaxWidth : maxWidth);
  // Un mot plus long qu'une ligne (adresse, nom sans espace) est coupé où il faut.
  const tokens = text.split(/\s+/).filter(Boolean).flatMap((word) => {
    if (widthOf(word) <= Math.min(maxWidth, firstMaxWidth)) return [word];
    const parts: string[] = [];
    let part = '';
    for (const ch of word) {
      if (part && widthOf(part + ch) > Math.min(maxWidth, firstMaxWidth)) {
        parts.push(part);
        part = '';
      }
      part += ch;
    }
    return part ? [...parts, part] : parts;
  });
  const lines: string[] = [];
  let line = '';
  for (const tok of tokens) {
    const candidate = line ? `${line} ${tok}` : tok;
    if (line && widthOf(candidate) > limit(lines.length)) {
      lines.push(line);
      line = tok;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = `${kept[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`;
  const max = limit(maxLines - 1);
  while (last.length > 1 && widthOf(`${last}…`) > max) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

/**
 * Coupe une adresse après une barre oblique (ou un point, un tiret) plutôt qu'au milieu d'un mot ;
 * un morceau trop long est coupé caractère par caractère. Rien n'est jamais retiré : l'adresse
 * recopiée bout à bout reste exacte.
 */
export function wrapUrl(url: string, widthOf: (s: string) => number, maxWidth: number): string[] {
  const pieces = url.split(/(?<=[/.\-?&=])/).flatMap((piece) => {
    if (widthOf(piece) <= maxWidth) return [piece];
    const out: string[] = [];
    let part = '';
    for (const ch of piece) {
      if (part && widthOf(part + ch) > maxWidth) {
        out.push(part);
        part = '';
      }
      part += ch;
    }
    return part ? [...out, part] : out;
  });
  const lines: string[] = [];
  let line = '';
  for (const piece of pieces) {
    if (line && widthOf(line + piece) > maxWidth) {
      lines.push(line);
      line = piece;
    } else {
      line += piece;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Taille la plus grande qui tient sur une ligne ; sinon la plus petite, sur plusieurs lignes. */
function fit(text: string, m: Measure, bold: boolean, maxSize: number, minSize: number, maxWidth: number, maxLines: number) {
  for (let size = maxSize; size >= minSize; size -= 1) {
    if (m.width(text, size, bold) <= maxWidth) return { size, lines: [text] };
  }
  return { size: minSize, lines: wrap(text, (s) => m.width(s, minSize, bold), maxWidth, maxLines) };
}

/**
 * Mise en page du certificat, sans dessin : la position de chaque élément, dans l'ordre de
 * lecture. `clean` remplace ce que la police ne sait pas dessiner (voir printable).
 */
export function layoutCertificate(
  input: CertificatePdfInput,
  m: Measure,
  clean: (s: string) => string = (s) => s,
  logo: { width: number; height: number } | null = null,
): CertificateLayout {
  const t = CERTIFICATE_TEXTS[input.locale];
  const c = input.certificate;
  const tier = c.certification.tier ?? certificationTier(c.certification.level);
  const { primary, accent } = PALETTES[tier];
  const [width, height] = PAPER_SIZES[input.paper];
  const left = SIDE;
  const right = width - SIDE;
  const blocks: Block[] = [];
  const text = (role: string, s: string, x: number, y: number, size: number, bold: boolean, color: RGB) =>
    blocks.push({ kind: 'text', role, text: s, x, y, size, bold, color });

  // Cadre : un filet couleur du niveau, un filet fin bleu.
  blocks.push({ kind: 'rect', x: 20, y: 20, width: width - 40, height: height - 40, stroke: accent, strokeWidth: 2 });
  blocks.push({ kind: 'rect', x: 27, y: 27, width: width - 54, height: height - 54, stroke: primary, strokeWidth: 0.6 });

  // En-tête : logo (CERT_LOGO_PATH) ou nom de la plateforme, et le niveau en toutes lettres.
  const headerY = height - 74;
  if (logo) {
    const scale = Math.min(150 / logo.width, 34 / logo.height, 1);
    blocks.push({ kind: 'logo', x: left, y: headerY - 8, width: logo.width * scale, height: logo.height * scale });
  } else {
    text('platform', t.platform, left, headerY, 18, true, primary);
  }
  const badge = t.tier[tier].toUpperCase();
  const badgeWidth = m.width(badge, 9, true) + 22;
  blocks.push({ kind: 'rect', x: right - badgeWidth, y: headerY - 5, width: badgeWidth, height: 19, fill: primary });
  text('tier', badge, right - badgeWidth + 11, headerY + 1, 9, true, WHITE);
  blocks.push({ kind: 'line', x1: left, y1: height - 94, x2: right, y2: height - 94, thickness: 0.8, color: accent });

  // Corps, centré : construit à partir de 0, puis placé au milieu de l'espace libre.
  const body: Block[] = [];
  let y = 0;
  const centered = (role: string, s: string, size: number, bold: boolean, color: RGB) =>
    body.push({ kind: 'text', role, text: s, x: (width - m.width(s, size, bold)) / 2, y, size, bold, color });
  const bodyWidth = right - left - 20;

  centered('kicker', t.kicker, 11.5, false, MUTED);
  const title = fit(clean(c.certification.title), m, true, 28, 18, bodyWidth, 2);
  y -= 40;
  title.lines.forEach((line, i) => {
    if (i) y -= title.size * 1.15;
    centered('title', line, title.size, true, primary);
  });
  y -= 22;
  centered('level', t.levelLine(t.tier[tier], c.certification.code), 10.5, false, MUTED);
  y -= 34;
  centered('awardedTo', t.awardedTo, 12, false, MUTED);
  const holder = fit(clean(c.holderName), m, false, 30, 16, bodyWidth, 2);
  y -= 40;
  holder.lines.forEach((line, i) => {
    if (i) y -= holder.size * 1.15;
    centered('holder', line, holder.size, false, primary);
  });
  y -= 16;
  body.push({ kind: 'line', x1: width / 2 - 55, y1: y, x2: width / 2 + 55, y2: y, thickness: 1.2, color: accent });
  const narrow = bodyWidth - 60;
  const statement = wrap(input.withLabs ? t.statementWithLabs : t.statementExamOnly, (s) => m.width(s, 10, false), narrow, 2);
  y -= 24;
  statement.forEach((line, i) => {
    if (i) y -= 13;
    centered('statement', line, 10, false, MUTED);
  });
  const description = clean(input.description.trim());
  if (description) {
    // « Compétences évaluées : » en gras, puis la description, sur deux lignes au plus.
    const labelWidth = m.width(t.skillsLabel, 10, true);
    const skills = wrap(description, (s) => m.width(s, 10, false), narrow, 2, narrow - labelWidth);
    y -= 20;
    skills.forEach((line, i) => {
      if (i) {
        y -= 13;
        centered('skills', line, 10, false, primary);
        return;
      }
      const x = (width - labelWidth - m.width(line, 10, false)) / 2;
      body.push({ kind: 'text', role: 'skillsLabel', text: t.skillsLabel, x, y, size: 10, bold: true, color: primary });
      body.push({ kind: 'text', role: 'skills', text: line, x: x + labelWidth, y, size: 10, bold: false, color: primary });
    });
  }
  // Haut du corps : capitales du surtitre ; bas : jambages de la dernière ligne.
  const top = 11.5 * 0.75;
  const bottom = y - 10 * 0.25;
  const free = { top: height - 104, bottom: BOTTOM_TOP + 10 };
  const shift = (free.top + free.bottom) / 2 - (top + bottom) / 2;
  for (const b of body) {
    if (b.kind === 'text') blocks.push({ ...b, y: b.y + shift });
    else if (b.kind === 'line') blocks.push({ ...b, y1: b.y1 + shift, y2: b.y2 + shift });
  }

  // Bas à gauche : dates, identifiant, organisme émetteur, clé de signature.
  const rows: [string, string][] = [
    [t.issuedOn, certificateDate(c.issuedAt, t)],
    c.expiresAt ? [t.validUntil, certificateDate(c.expiresAt, t)] : [t.validity, t.noExpiry],
    [t.certificateId, c.serial],
    [t.issuer, t.issuerName],
  ];
  if (c.signatureKeyId) rows.push([t.signingKey, c.signatureKeyId]);
  const detailsRight = width * 0.47;
  const labelColumn = Math.max(...rows.map(([label]) => m.width(label.trim(), 8.5, false))) + 10;
  let rowY = 158;
  for (const [label, value] of rows) {
    const lines = wrap(clean(value), (s) => m.width(s, 8.5, true), detailsRight - left - labelColumn, 2);
    text('detailLabel', label.trim(), left, rowY, 8.5, false, MUTED);
    lines.forEach((line, i) => {
      if (i) rowY -= 11;
      text('detailValue', line, left + labelColumn, rowY, 8.5, true, primary);
    });
    rowY -= 15;
  }

  // Sceau propre à SysMaster : deux hexagones et un monogramme, sans rien d'un sceau officiel.
  const seal = { cx: width * 0.565, cy: 114, radius: 42 };
  blocks.push({ kind: 'hexagon', ...seal, stroke: accent, strokeWidth: 2 });
  blocks.push({ kind: 'hexagon', ...seal, radius: seal.radius - 5, stroke: primary, strokeWidth: 0.6 });
  const sealText = (s: string, dy: number, size: number) => text('seal', s, seal.cx - m.width(s, size, true) / 2, seal.cy + dy, size, true, primary);
  sealText(t.platform.toUpperCase(), 13, 6.5);
  sealText('SM', -5, 20);
  sealText(badge, -19, 6);

  // Bas à droite : QR code, et l'adresse de vérification alignée à droite contre lui.
  const qrSize = 86;
  const qrX = right - qrSize;
  blocks.push({ kind: 'qr', data: input.verifyUrl, x: qrX, y: 76, size: qrSize });
  const textRight = qrX - 12;
  const textWidth = textRight - (seal.cx + seal.radius + 14);
  let vy = 140;
  text('verifyLabel', t.verifyLabel, textRight - m.width(t.verifyLabel, 8.5, true), vy, 8.5, true, primary);
  const urlWidth = (s: string) => m.width(s, 7.5, false);
  for (const line of wrapUrl(clean(input.verifyUrl), urlWidth, textWidth)) {
    vy -= 11;
    text('verifyUrl', line, textRight - urlWidth(line), vy, 7.5, false, MUTED);
  }

  // Pied de page : caractère privé de la certification ; le PDF n'est qu'une copie.
  const notes = [
    ...wrap(t.privateNotice, (s) => m.width(s, 6.8, false), right - left, 2).map((s) => ['privateNotice', s] as const),
    ...wrap(t.copyNotice, (s) => m.width(s, 6.8, false), right - left, 2).map((s) => ['copyNotice', s] as const),
  ];
  let ny = 38 + (notes.length - 1) * 8.5;
  for (const [role, line] of notes) {
    text(role, line, (width - m.width(line, 6.8, false)) / 2, ny, 6.8, false, MUTED);
    ny -= 8.5;
  }

  return { width, height, tier, blocks };
}

/** DejaVu : couvre les alphabets latins, grec et cyrillique, pour écrire tous les noms tels quels. */
let fonts: Promise<{ regular: Buffer; bold: Buffer }> | null = null;
export function loadFonts() {
  fonts ??= Promise.all([
    readFile(require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf')),
    readFile(require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf')),
  ]).then(([regular, bold]) => ({ regular, bold }));
  return fonts;
}

/**
 * Remplace ce que la police ne sait pas dessiner : lettre sans accent si possible, sinon « ? ».
 * Un nom ne s'affiche jamais en carrés vides.
 */
export function printable(text: string, has: (codePoint: number) => boolean): string {
  return [...text.normalize('NFC')]
    .map((ch) => {
      if (has(ch.codePointAt(0)!)) return ch;
      const plain = ch.normalize('NFD').replace(/\p{M}/gu, '');
      return plain && [...plain].every((c) => has(c.codePointAt(0)!)) ? plain : '?';
    })
    .join('');
}

const isPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/**
 * Certificat au format PDF, en paysage (A4 ou US Letter), en français ou en anglais, avec le même
 * contenu que la page de vérification et un QR code vectoriel vers elle. Tout le texte est du vrai
 * texte (sélectionnable, polices intégrées) ; le PDF n'est qu'une copie : la page /verify fait foi.
 */
export async function renderCertificatePdf(input: CertificatePdfInput, logoBytes: Uint8Array | null = null): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const { regular, bold } = await loadFonts();
  const [font, strong] = await Promise.all([doc.embedFont(regular, { subset: true }), doc.embedFont(bold, { subset: true })]);
  const glyphs = new Set(font.getCharacterSet());
  const clean = (s: string) => printable(s, (cp) => glyphs.has(cp));
  const measure: Measure = { width: (s, size, b) => (b ? strong : font).widthOfTextAtSize(s, size) };
  const logo = !logoBytes ? null : isPng(logoBytes) ? await doc.embedPng(logoBytes) : isJpeg(logoBytes) ? await doc.embedJpg(logoBytes) : null;

  const t = CERTIFICATE_TEXTS[input.locale];
  const c = input.certificate;
  const layout = layoutCertificate(input, measure, clean, logo ? { width: logo.width, height: logo.height } : null);
  const issued = new Date(c.issuedAt);
  doc.setTitle(clean(t.documentTitle(c.certification.title, c.holderName)), { showInWindowTitleBar: true });
  doc.setAuthor('SysMaster');
  doc.setSubject(t.documentSubject(c.serial));
  doc.setKeywords([c.serial, c.certification.code, t.tier[layout.tier]]);
  doc.setLanguage(t.documentLanguage);
  doc.setProducer('SysMaster');
  doc.setCreator('SysMaster');
  doc.setCreationDate(issued);
  doc.setModificationDate(issued);

  const page = doc.addPage([layout.width, layout.height]);
  for (const b of layout.blocks) draw(page, b, font, strong, logo);
  return doc.save();
}

function draw(page: PDFPage, b: Block, font: PDFFont, strong: PDFFont, logo: PDFImage | null) {
  switch (b.kind) {
    case 'text':
      page.drawText(b.text, { x: b.x, y: b.y, size: b.size, font: b.bold ? strong : font, color: b.color });
      return;
    case 'rect':
      page.drawRectangle({ x: b.x, y: b.y, width: b.width, height: b.height, color: b.fill, borderColor: b.stroke, borderWidth: b.stroke ? b.strokeWidth ?? 1 : 0 });
      return;
    case 'line':
      page.drawLine({ start: { x: b.x1, y: b.y1 }, end: { x: b.x2, y: b.y2 }, thickness: b.thickness, color: b.color });
      return;
    case 'hexagon': {
      // Chemin SVG : l'axe des y descend, à partir du centre donné en x, y.
      const points = Array.from({ length: 6 }, (_, i) => {
        const a = ((-90 + 60 * i) * Math.PI) / 180;
        return `${(b.radius * Math.cos(a)).toFixed(2)} ${(b.radius * Math.sin(a)).toFixed(2)}`;
      });
      page.drawSvgPath(`M ${points.join(' L ')} Z`, { x: b.cx, y: b.cy, borderColor: b.stroke, borderWidth: b.strokeWidth });
      return;
    }
    case 'qr':
      drawQr(page, b.data, b.x, b.y, b.size);
      return;
    case 'logo':
      if (logo) page.drawImage(logo, { x: b.x, y: b.y, width: b.width, height: b.height });
      return;
  }
}

/** QR code dessiné en carrés (vectoriel, net à toute taille), avec sa marge blanche. */
function drawQr(page: PDFPage, data: string, x: number, y: number, size: number) {
  const qr = qrcode(0, 'M');
  qr.addData(data);
  qr.make();
  const n = qr.getModuleCount();
  const cell = size / (n + 4);
  page.drawRectangle({ x, y, width: size, height: size, color: WHITE });
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (qr.isDark(r, col)) page.drawRectangle({ x: x + (col + 2) * cell, y: y + size - (r + 3) * cell, width: cell, height: cell, color: QR_INK });
    }
  }
}

/**
 * Le logo vient de CERT_LOGO_PATH (PNG ou JPEG), lu une fois. Sans logo, l'en-tête écrit le nom de
 * la plateforme : on n'invente pas d'identité graphique officielle.
 */
@Injectable()
export class PdfLibCertificateRenderer extends CertificateRenderer {
  private readonly logger = new Logger('CertificatePdf');
  private logo: Promise<Uint8Array | null> | null = null;

  private loadLogo(): Promise<Uint8Array | null> {
    const path = process.env.CERT_LOGO_PATH?.trim();
    if (!path) return Promise.resolve(null);
    this.logo ??= readFile(path).then(
      (bytes) => {
        if (isPng(bytes) || isJpeg(bytes)) return bytes;
        this.logger.warn('CERT_LOGO_PATH n’est ni un PNG ni un JPEG : les certificats affichent le nom de la plateforme.');
        return null;
      },
      (err: Error) => {
        this.logger.warn(`Logo des certificats illisible (CERT_LOGO_PATH) : ${err.message}. Les certificats affichent le nom de la plateforme.`);
        return null;
      },
    );
    return this.logo;
  }

  async pdf(input: CertificatePdfInput): Promise<Uint8Array> {
    return renderCertificatePdf(input, await this.loadLogo());
  }
}
