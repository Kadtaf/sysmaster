import type { ContentLocale, ContentTranslationInfo } from '@sysmaster/contracts';
import type { Locale } from '@/i18n/config';

interface NoticeTexts {
  translatedUnreviewed: string;
  translationOutdated: string;
  notTranslated: string;
}

/**
 * Langue et avertissement d'un contenu pédagogique traduit (fiche, cours, leçon, parcours).
 * `lang` n'est posé que si le contenu n'est pas dans la langue de la page (lecteurs d'écran).
 * L'avertissement n'apparaît que hors français : la version française fait foi.
 */
export function contentTranslation(
  locale: Locale,
  contentLocale: ContentLocale,
  translation: ContentTranslationInfo | null,
  texts: NoticeTexts,
): { lang: ContentLocale | undefined; notice: string } {
  const lang = contentLocale !== locale ? contentLocale : undefined;
  const notice =
    locale === 'fr' ? '' : !translation ? texts.notTranslated : translation.outdated ? texts.translationOutdated : translation.reviewed ? '' : texts.translatedUnreviewed;
  return { lang, notice };
}
