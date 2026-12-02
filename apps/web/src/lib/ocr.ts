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
