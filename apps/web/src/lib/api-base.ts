/** URL publique de l'API, appelée depuis le navigateur (sans dépendance serveur : importable partout). */
export const publicApiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

/**
 * Langue des messages de l'API depuis le navigateur : celle de la page (<html lang>), qui suit le choix
 * de la personne (cookie) plutôt que la langue du navigateur.
 */
export function localeHeader(): Record<string, string> {
  const lang = typeof document === 'undefined' ? '' : document.documentElement.lang;
  return lang === 'en' || lang === 'fr' ? { 'Accept-Language': lang } : {};
}
