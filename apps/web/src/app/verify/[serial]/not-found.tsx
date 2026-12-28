import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { getI18n } from '@/i18n/server';

/** NOT_FOUND : aucun certificat ne porte ce numéro (ou la saisie n'en est pas un). */
export default async function CertificateNotFound() {
  const { t: all } = await getI18n();
  const t = all.verify;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div role="status" className="flex items-start gap-3 rounded-lg border border-red-600/40 bg-red-50 p-4 dark:bg-red-950/30">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden />
        <div>
          <h1 className="font-semibold">{t.status.NOT_FOUND}</h1>
          <p className="text-sm">{t.statusLabel}<span className="font-mono">NOT_FOUND</span></p>
          <p className="mt-1 text-sm text-muted-foreground">{t.notFoundLead}</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t.privateNotice}</p>
      <Link href="/certifications" className="text-sm underline underline-offset-4">{t.notFoundHome}</Link>
    </div>
  );
}
