import type { ScreenshotReadingDto } from '@sysmaster/contracts';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { ApiClient } from './api';

/** Côté le plus long recommandé pour la vision : au-delà, l'image serait réduite côté serveur. */
export const VISION_MAX_EDGE = 1568;

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

/** Choix d'une capture dans la photothèque (pas d'appareil photo, pas de métadonnées demandées). */
export async function pickScreenshot(): Promise<PickedImage | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, exif: false, quality: 1 });
  const asset = res.canceled ? null : res.assets?.[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/**
 * Réduit la capture à 1568 px au plus et la réenregistre en PNG : le fichier envoyé est une nouvelle
 * image, sans les métadonnées de l'original (position, appareil, date).
 */
export async function prepareForVision(image: PickedImage): Promise<string> {
  let context = ImageManipulator.manipulate(image.uri);
  const longest = Math.max(image.width, image.height);
  if (longest > VISION_MAX_EDGE) {
    context = context.resize(image.width >= image.height ? { width: VISION_MAX_EDGE } : { height: VISION_MAX_EDGE });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.PNG });
  return saved.uri;
}

/** Envoie la capture préparée au modèle de vision (connecté, quota IA). */
export async function readWithAi(api: ApiClient, uri: string, platform: string): Promise<ScreenshotReadingDto> {
  const form = new FormData();
  form.append('platform', platform);
  // React Native : un fichier local s'ajoute par son adresse, son nom et son type.
  form.append('image', { uri, name: 'capture.png', type: 'image/png' } as unknown as Blob);
  return api.postForm<ScreenshotReadingDto>('/diagnostic/screenshot', form, { timeoutMs: 90_000 });
}

/** Texte ajouté à l'extrait de journal, comme sur le site. */
export function evidenceFrom(reading: ScreenshotReadingDto, header = '--- Capture lue par l’IA ---'): string {
  return [header, reading.description, reading.visibleText].filter(Boolean).join('\n');
}
