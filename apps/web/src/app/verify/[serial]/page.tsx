import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import qrcode from 'qrcode-generator';
import { verificationStatus, type CertificateDto } from '@sysmaster/contracts';
import { BadgeCheck, FileDown, ShieldAlert } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { FrameworkView } from '@/components/certificates/framework-view';
import { ShareActions } from '@/components/certificates/share-actions';
import { apiGet, ApiUnavailableError, publicApiBase } from '@/lib/api';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { ConfirmHolderForm } from './confirm-holder-form';
import { PrintButton } from './print-button';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ serial: string }> };

/** Un seul appel à l'API par affichage, partagé par les métadonnées et la page. */
const loadCertificate = cache((serial: string) => apiGet<CertificateDto>(`/certificates/${encodeURIComponent(serial)}`));

/** Adresse publique de la page (même base que le QR code du PDF : SYSMASTER_PUBLIC_URL). */
function verifyUrl(serial: string): string {
  const site = (process.env.SYSMASTER_PUBLIC_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');
  return `${site}/verify/${serial}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ serial }, { t }] = await Promise.all([params, getI18n()]);
  const c = await loadCertificate(serial).catch(() => null);
  const title = t.verify.metaTitle(c?.serial ?? serial);
  if (!c) return { title, robots: { index: false } };
  // Aperçu de partage (LinkedIn, messageries) : la certification et l'émetteur, jamais un nom masqué.
  const description = t.verify.metaDescription(c.certification.title);
  return {
    title,
    description,
    robots: { index: false },
    alternates: { canonical: verifyUrl(c.serial) },
    openGraph: { type: 'website', siteName: 'SysMaster', title: `${c.certification.title} · SysMaster`, description, url: verifyUrl(c.serial) },
    twitter: { card: 'summary', title: `${c.certification.title} · SysMaster`, description },
  };
}

/** QR code (SVG) vers cette page de vérification : on scanne le papier, on lit la vérité ici. */
function qrSvg(url: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true });
}

/**
 * Vérification publique d'un certificat. La page fait foi : statut (VALID, EXPIRED, REVOKED,
 * NOT_FOUND) et signature vérifiés par le serveur au moment de la consultation. Le nom du
 * titulaire n'apparaît que s'il l'a accepté ; sinon, un tiers peut seulement confirmer un nom.
 */
export default async function VerifyPage({ params }: Props) {
  const { serial } = await params;
  let c: CertificateDto | null;
  try {
    c = await loadCertificate(serial);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!c) notFound();
  const url = verifyUrl(c.serial);
  const status = verificationStatus(c);
  const trusted = status === 'VALID' && c.signatureValid;
  const { t: all, locale } = await getI18n();
  const t = all.verify;
  const day = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long', timeZone: 'UTC' });
  const withLabs = c.evaluation.labs.length > 0;
  const tierLabel = all.labels.tier[c.certification.tier];

  return (
    <div className="space-y-8">
      <div
        role="status"
        className={`flex items-start gap-3 rounded-lg border p-4 print:hidden ${trusted ? 'border-green-600/40 bg-green-50 dark:bg-green-950/30' : 'border-red-600/40 bg-red-50 dark:bg-red-950/30'}`}
      >
        {trusted ? <BadgeCheck className="mt-0.5 size-5 shrink-0 text-green-700" aria-hidden /> : <ShieldAlert className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden />}
        <div>
          <p className="font-semibold">{c.signatureValid ? t.status[status] : t.badSignature}</p>
          <p className="text-sm">
            {t.statusLabel}<span className="font-mono">{c.signatureValid ? status : `${status} · SIGNATURE_INVALID`}</span>
          </p>
          <p className="text-sm text-muted-foreground">
            {c.status === 'revoked' && t.revoked(day(c.revokedAt!), c.revokeReason ?? '')}
            {c.status === 'expired' && t.expired(day(c.expiresAt!))}
            {t.checked}
          </p>
        </div>
      </div>

      <section
        aria-label={t.certificate}
        className="mx-auto max-w-3xl rounded-xl border-4 border-double border-slate-300 bg-white p-6 text-center text-slate-900 shadow-sm sm:p-10 print:border-slate-400 print:shadow-none"
      >
        <p className="text-sm uppercase tracking-[0.3em] text-slate-600">{t.header}</p>
        <h1 className="mt-6 text-2xl font-bold break-words sm:text-3xl">{c.certification.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{t.level(tierLabel, c.certification.code)}</p>
        <p className="mt-8 text-slate-600">{t.awardedTo}</p>
        {c.holderName !== null
          ? <p className="mt-2 font-serif text-3xl break-words sm:text-4xl">{c.holderName}</p>
          : <p className="mt-2 text-lg italic text-slate-600">{t.holderHidden}</p>}
        <p className="mx-auto mt-6 max-w-xl text-sm text-slate-600">{withLabs ? t.reasonWithLabs : t.reasonExamOnly}</p>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-6 text-left text-sm">
          <div className="space-y-1">
            <dl className="space-y-1">
              <div><dt className="inline text-slate-600">{t.issued}</dt><dd className="inline">{day(c.issuedAt)}</dd></div>
              <div><dt className="inline text-slate-600">{c.expiresAt ? t.validUntil : t.validity}</dt><dd className="inline">{c.expiresAt ? day(c.expiresAt) : t.noLimit}</dd></div>
              <div><dt className="inline text-slate-600">{t.number}</dt><dd className="inline font-mono">{c.serial}</dd></div>
              <div><dt className="inline text-slate-600">{t.issuer}</dt><dd className="inline">{t.issuerName}</dd></div>
            </dl>
            <p className="max-w-xs break-all text-xs text-slate-600">{t.verification(url)}</p>
          </div>
          <div className="w-28" role="img" aria-label={t.qr} dangerouslySetInnerHTML={{ __html: qrSvg(url) }} />
        </div>
      </section>

      <section aria-labelledby="verify-details" className="mx-auto max-w-3xl space-y-4 rounded-lg border p-6">
        <h2 id="verify-details" className="text-lg font-semibold">{t.details}</h2>
        <dl className="space-y-4 text-sm">
          <div>
            <dt className="font-medium">{t.skills}</dt>
            <dd className="mt-1 text-muted-foreground">{c.certification.description}</dd>
          </div>
          {c.framework && (
            <div>
              <dt className="font-medium">{all.framework.title}</dt>
              <dd className="mt-1"><FrameworkView framework={c.framework} t={all.framework} /></dd>
            </div>
          )}
          <div>
            <dt className="font-medium">{t.method}</dt>
            <dd className="mt-1 space-y-1 text-muted-foreground">
              <p>{t.methodExam(c.evaluation.passScore)}</p>
              {withLabs ? (
                <>
                  <p>{t.methodLabs}</p>
                  <ul className="list-disc pl-5">
                    {c.evaluation.labs.map((l) => <li key={l.slug}>{l.title}</li>)}
                  </ul>
                  {!c.evaluation.labsSigned && <p className="text-xs">{t.labsUnsigned}</p>}
                </>
              ) : <p>{t.methodNoLabs}</p>}
            </dd>
          </div>
          <div>
            <dt className="font-medium">{t.signature}</dt>
            <dd className={`mt-1 ${c.signatureValid ? 'text-muted-foreground' : 'font-medium text-red-700 dark:text-red-400'}`}>
              {c.signatureValid ? t.signatureOk(c.signatureFormat, c.signatureKeyId) : t.signatureBad}
            </dd>
          </div>
        </dl>
        <p className="border-t pt-4 text-xs text-muted-foreground">{t.privateNotice}</p>
      </section>

      {c.holderName === null && (
        <section className="mx-auto max-w-3xl rounded-lg border p-6 print:hidden">
          <ConfirmHolderForm serial={c.serial} />
        </section>
      )}

      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 print:hidden">
        <div className="flex flex-wrap justify-center gap-3">
          {/* Le même certificat dans la langue de la page, au format A4 ou US Letter ; pas de PDF public d'un nom masqué. */}
          {trusted && c.holderNamePublic && (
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
        </div>
        {trusted && !c.holderNamePublic && <p className="text-sm text-muted-foreground">{t.pdfOwnerOnly}</p>}
        {trusted && (
          <div className="w-full">
            <h2 className="sr-only">{t.share}</h2>
            <div className="flex justify-center">
              <ShareActions url={url} serial={c.serial} title={c.certification.title} issuedAt={c.issuedAt} expiresAt={c.expiresAt} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
