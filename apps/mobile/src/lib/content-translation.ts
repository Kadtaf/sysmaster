import type { ContentTranslationInfo } from '@sysmaster/contracts';
import type { Locale } from '../i18n';

interface NoticeTexts {
  translatedUnreviewed: string;
  translationOutdated: string;
  notTranslated: string;
}

/** Avertissement d'un contenu pédagogique traduit (cours, leçon, parcours) : jamais en français, la version française fait foi. */
export function translationNotice(locale: Locale, translation: ContentTranslationInfo | null, texts: NoticeTexts): string {
  if (locale === 'fr') return '';
  if (!translation) return texts.notTranslated;
  if (translation.outdated) return texts.translationOutdated;
  return translation.reviewed ? '' : texts.translatedUnreviewed;
}
