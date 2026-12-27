'use client';

import { CERTIFICATE_LOCALES, CERTIFICATE_PAPERS, type CertificateLocale, type CertificatePaper } from '@sysmaster/contracts';
import { FileDown } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { publicApiBase } from '@/lib/api-base';
import { useI18n } from '@/i18n/client';

const PAPER_NAME: Record<CertificatePaper, string> = { a4: 'A4', letter: 'US Letter' };

/**
 * PDF du titulaire, en français ou en anglais, A4 ou US Letter : téléchargé avec sa session, il
 * reste disponible même quand son nom est masqué sur la page publique.
 */
export function OwnerPdf({ serial }: { serial: string }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.myCerts;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const download = (lang: CertificateLocale, paper: CertificatePaper) =>
    startTransition(async () => {
      setError(null);
      const res = await fetch(`${publicApiBase}/certificates/${encodeURIComponent(serial)}/pdf?lang=${lang}&paper=${paper}`, {
        headers: session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {},
      }).catch(() => null);
      if (!res?.ok) {
        setError(t.pdfFailed(res?.status ?? 0));
        return;
      }
      // Même nom que le téléchargement public (l'en-tête Content-Disposition n'est pas lisible en CORS).
      const name = `${lang === 'en' ? 'certificate' : 'certificat'}-${serial.replace(/[^A-Za-z0-9-]/g, '')}${paper === 'letter' ? '-letter' : ''}.pdf`;
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = href;
      a.download = name;
      a.click();
      URL.revokeObjectURL(href);
    });

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{t.pdf}</p>
      <div className="flex flex-wrap gap-2">
        {CERTIFICATE_LOCALES.flatMap((lang) =>
          CERTIFICATE_PAPERS.map((paper) => (
            <Button
              key={`${lang}-${paper}`}
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => download(lang, paper)}
              aria-label={t.pdfLabel(t.langs[lang], PAPER_NAME[paper])}
            >
              <FileDown className="size-4" aria-hidden /> {t.pdfFile(t.langs[lang], PAPER_NAME[paper])}
            </Button>
          )),
        )}
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-red-700 dark:text-red-400">{error ?? ''}</p>
    </div>
  );
}
