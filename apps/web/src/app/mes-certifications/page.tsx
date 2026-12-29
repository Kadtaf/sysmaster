import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { verificationStatus, type CertificateDto, type MySkillPassportDto } from '@sysmaster/contracts';
import { ExternalLink } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ShareActions } from '@/components/certificates/share-actions';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { serverAccessToken } from '@/lib/session';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { NameVisibility } from './name-visibility';
import { OwnerPdf } from './owner-pdf';
import { PassportSettings } from './passport-settings';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.myCerts.title, robots: { index: false } };
}

/**
 * Mes certifications : chaque certificat, son statut vérifié (signature comprise), ses compétences,
 * ses PDF en français et en anglais, son lien de vérification à partager, et le choix d'afficher ou
 * non le nom du titulaire sur la page publique. Rien n'est publié d'autre que la page de chaque certificat,
 * sauf si la personne active son passeport.
 */
export default async function MyCertificationsPage() {
  const token = await serverAccessToken();
  if (!token) redirect('/connexion?callbackUrl=/mes-certifications');
  let certs: CertificateDto[] | null;
  let passport: MySkillPassportDto | null;
  try {
    [certs, passport] = await Promise.all([
      apiGet<CertificateDto[]>('/certificates/mine', token),
      apiGet<MySkillPassportDto>('/me/skill-passport', token),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!certs) redirect('/connexion?callbackUrl=/mes-certifications');
  const { t: all, locale } = await getI18n();
  const t = all.myCerts;
  const v = all.verify;
  const day = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long', timeZone: 'UTC' });
  const site = (process.env.SYSMASTER_PUBLIC_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="max-w-3xl text-muted-foreground">{t.lead}</p>
      </div>

      {(certs.length > 0 || passport?.token) && <PassportSettings site={site} initial={passport?.token ?? null} />}

      {certs.length === 0 ? (
        <Card>
          <h2 className="text-lg font-semibold leading-tight">{t.none}</h2>
          <CardDescription>{t.noneLead}</CardDescription>
          <Link href="/certifications" className={`${buttonVariants({ size: 'sm' })} mt-4`}>{t.browse}</Link>
        </Card>
      ) : (
        <ul className="space-y-4">
          {certs.map((c) => {
            const status = verificationStatus(c);
            const trusted = status === 'VALID' && c.signatureValid;
            const url = `${site}/verify/${c.serial}`;
            return (
              <li key={c.serial}>
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold leading-tight break-words">{c.certification.title}</h2>
                      <CardDescription>
                        {t.issued(day(c.issuedAt))} · {c.expiresAt ? t.validUntil(day(c.expiresAt)) : t.noExpiry}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge>{all.labels.tier[c.certification.tier]}</Badge>
                      <Badge className={trusted ? 'bg-green-700 text-white' : 'bg-red-700 text-white'}>
                        {c.signatureValid ? v.status[status] : v.badSignature}
                      </Badge>
                    </div>
                  </div>
                  {c.status === 'revoked' && <p className="text-sm text-red-700 dark:text-red-400">{v.revoked(day(c.revokedAt!), c.revokeReason ?? '')}</p>}
                  <dl className="space-y-3 text-sm">
                    <div>
                      <dt className="font-medium">{v.number}</dt>
                      <dd className="font-mono">{c.serial}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{v.skills}</dt>
                      <dd className="text-muted-foreground">{c.certification.description}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{v.method}</dt>
                      <dd className="text-muted-foreground">
                        {v.methodExam(c.evaluation.passScore)}{' '}
                        {c.evaluation.labs.length > 0 ? `${v.methodLabs} ${c.evaluation.labs.map((l) => l.title).join(', ')}.` : v.methodNoLabs}
                      </dd>
                    </div>
                  </dl>
                  <Link href={`/verify/${c.serial}`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                    <ExternalLink className="size-4" aria-hidden /> {t.verifyPage}
                  </Link>
                  {trusted ? (
                    <>
                      <OwnerPdf serial={c.serial} />
                      <ShareActions url={url} serial={c.serial} title={c.certification.title} issuedAt={c.issuedAt} expiresAt={c.expiresAt} />
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">{t.pdfUnavailable}</p>
                  )}
                  <NameVisibility serial={c.serial} initial={c.holderNamePublic} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
