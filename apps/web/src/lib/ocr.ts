'use client';

import { maskPersonalData, type MaskedText } from '@sysmaster/contracts';

/** Taille d'image acceptée : une capture d'écran 4K en PNG dépasse rarement 8 Mo. */
export const SCREENSHOT_MAX_BYTES = 10 * 1024 * 1024;
export const SCREENSHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp'];

export interface ScreenshotText extends MaskedText {
  /** Confiance moyenne de la lecture (0 à 100) : en dessous de 60, le texte est souvent approximatif. */
  confidence: number;
}

/** Lignes vides en série et espaces de bord retirés : la mise en page d'une fenêtre n'aide pas au diagnostic. */
export function tidyOcrText(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Lit le texte d'une capture d'écran dans le navigateur (Tesseract compilé en WebAssembly).
 * L'image ne quitte jamais l'appareil : seuls les fichiers du moteur sont chargés, depuis le site
 * (public/ocr). Le texte obtenu est masqué (e-mails, secrets…) avant d'être montré.
 */
export async function readScreenshot(file: Blob, onProgress: (ratio: number) => void): Promise<ScreenshotText> {
  const { createWorker, OEM } = await import('tesseract.js');
  const worker = await createWorker(['fra', 'eng'], OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr/lang',
    // Le worker est chargé depuis son fichier (et non une URL blob:) : la politique de contenu reste fermée.
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return { ...maskPersonalData(tidyOcrText(data.text)), confidence: Math.round(data.confidence) };
  } finally {
    await worker.terminate();
  }
}

/** Côté le plus long recommandé par Anthropic pour la vision : au-delà, l'image est réduite côté serveur. */
const VISION_MAX_EDGE = 1568;
const VISION_MAX_BYTES = 4.5 * 1024 * 1024;

/**
 * Prépare une capture pour le modèle de vision : réduite à 1568 px au plus et réencodée par un canvas,
 * ce qui retire au passage les métadonnées du fichier (position GPS, appareil, date de prise de vue).
 */
export async function prepareForVision(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, VISION_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponible');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string, quality?: number) =>
    new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encodage impossible'))), type, quality));
  // PNG garde le texte net ; une capture très chargée (photo d'écran) passe en JPEG.
  const png = await encode('image/png');
  return png.size <= VISION_MAX_BYTES ? png : encode('image/jpeg', 0.9);
}
