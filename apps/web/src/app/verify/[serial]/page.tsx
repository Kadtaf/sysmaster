import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import qrcode from 'qrcode-generator';
import type { CertificateDto, CertificateStatus } from '@sysmaster/contracts';
import { BadgeCheck, FileDown, ShieldAlert } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { apiGet, ApiUnavailableError, publicApiBase } from '@/lib/api';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { PrintButton } from './print-button';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ serial: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ serial }, { t }] = await Promise.all([params, getI18n()]);
  return { title: t.verify.metaTitle(serial), robots: { index: false } };
}


/** QR code (SVG) vers cette page de vérification : on scanne le papier, on lit la vérité ici. */
function qrSvg(url: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true });
}

/**
 * Vérification publique d'un certificat, et certificat imprimable. La page fait foi : statut
 * (valide, expiré, révoqué) et signature vérifiés par l'API au moment de la consultation.
 */
export default async function VerifyPage({ params }: Props) {
  const { serial } = await params;
  let c: CertificateDto | null;
  try {
    c = await apiGet<CertificateDto>(`/certificates/${encodeURIComponent(serial)}`);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!c) notFound();
  // Même adresse que le PDF (API : SYSMASTER_PUBLIC_URL) : le QR code de la page et celui du papier se valent.
  const site = (process.env.SYSMASTER_PUBLIC_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const url = `${site}/verify/${c.serial}`;
  const trusted = c.status === 'valid' && c.signatureValid;
  const { t: all, locale } = await getI18n();
  const t = all.verify;
  const STATUS: Record<CertificateStatus, string> = t.status;
  const day = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long', timeZone: 'UTC' });

  return (
    <div className="space-y-8">
      <div
        role="status"
        className={`flex items-start gap-3 rounded-lg border p-4 print:hidden ${trusted ? 'border-green-600/40 bg-green-50 dark:bg-green-950/30' : 'border-red-600/40 bg-red-50 dark:bg-red-950/30'}`}
      >
        {trusted ? <BadgeCheck className="mt-0.5 size-5 text-green-700" aria-hidden /> : <ShieldAlert className="mt-0.5 size-5 text-red-700" aria-hidden />}
        <div>
          <p className="font-semibold">{c.signatureValid ? STATUS[c.status] : t.badSignature}</p>
          <p className="text-sm text-muted-foreground">
            {c.status === 'revoked' && t.revoked(day(c.revokedAt!), c.revokeReason ?? '')}
            {c.status === 'expired' && t.expired(day(c.expiresAt!))}
            {t.checked}
          </p>
        </div>
      </div>

      <section
        aria-label={t.certificate}
        className="mx-auto max-w-3xl rounded-xl border-4 border-double border-slate-300 bg-white p-10 text-center text-slate-900 shadow-sm print:border-slate-400 print:shadow-none"
      >
        <p className="text-sm uppercase tracking-[0.3em] text-slate-500">{t.header}</p>
        <h1 className="mt-6 text-3xl font-bold">{c.certification.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{t.level(all.labels.tier[c.certification.tier], c.certification.code)}</p>
        <p className="mt-8 text-slate-600">{t.awardedTo}</p>
        <p className="mt-2 font-serif text-4xl">{c.holderName}</p>
        <p className="mx-auto mt-6 max-w-xl text-sm text-slate-600">
          {t.reason}
        </p>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-6 text-left text-sm">
          <dl className="space-y-1">
            <div><dt className="inline text-slate-500">{t.issued}</dt><dd className="inline">{day(c.issuedAt)}</dd></div>
            <div><dt className="inline text-slate-500">{c.expiresAt ? t.validUntil : t.validity}</dt><dd className="inline">{c.expiresAt ? day(c.expiresAt) : t.noLimit}</dd></div>
            <div><dt className="inline text-slate-500">{t.number}</dt><dd className="inline font-mono">{c.serial}</dd></div>
            <div className="max-w-xs break-all text-xs text-slate-500">{t.verification(url)}</div>
          </dl>
          <div className="w-28" aria-label={t.qr} dangerouslySetInnerHTML={{ __html: qrSvg(url) }} />
        </div>
      </section>

      <div className="flex flex-wrap justify-center gap-3 print:hidden">
        {/* Le même certificat dans la langue de la page, au format A4 ou US Letter. */}
        {trusted && (
          [['a4', t.pdfA4, 'A4'], ['letter', t.pdfLetter, 'US Letter']] as const).map(([paper, label, name]) => (
          <a
            key={paper}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
            href={`${publicApiBase}/certificates/${encodeURIComponent(c.serial)}/pdf?lang=${locale}&paper=${paper}`}
            aria-label={t.pdfLabel(name)}
            download
          >
            <FileDown className="size-4" aria-hidden /> {label}
          </a>
        ))}
        <PrintButton />
        {trusted && (
        <a
          className="inline-flex items-center rounded-md border px-4 py-2 text-sm hover:bg-muted"
          href={`https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(c.certification.title)}&organizationName=SysMaster&certId=${encodeURIComponent(c.serial)}&certUrl=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.linkedin}
        </a>
        )}
      </div>
    </div>
  );
}
