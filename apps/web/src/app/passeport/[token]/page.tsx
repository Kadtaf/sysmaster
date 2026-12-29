import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { SkillPassportDto } from '@sysmaster/contracts';
import { BadgeCheck } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { FrameworkView } from '@/components/certificates/framework-view';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { ApiUnavailableError, apiGet } from '@/lib/api';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ token: string }> };

/** Un seul appel à l'API par affichage, partagé par les métadonnées et la page. */
const loadPassport = cache((token: string) => apiGet<SkillPassportDto>(`/skill-passports/${encodeURIComponent(token)}`));

/** Jamais indexé ; l'aperçu de partage ne donne pas le nom : la page peut être désactivée, pas un aperçu déjà copié. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.passport.title, description: t.passport.metaDescription, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

/**
 * Passeport public de compétences : les certificats valides que la personne a choisi de réunir, relus
 * et vérifiés par le serveur à chaque visite. Ni score, ni échec, ni adresse e-mail.
 */
export default async function PassportPage({ params }: Props) {
  const { token } = await params;
  let p: SkillPassportDto | null;
  try {
    p = await loadPassport(token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!p) notFound();
  const { t: all, locale } = await getI18n();
  const t = all.passport;
  const day = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long', timeZone: 'UTC' });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{t.title}</p>
        <h1 className="text-3xl font-bold break-words">{p.holderName ?? t.title}</h1>
        {p.certificates.length > 0 && (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <BadgeCheck className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400" aria-hidden /> {t.checked(p.certificates.length)}
          </p>
        )}
      </div>

      {p.certificates.length === 0 ? (
        <Card><CardDescription>{t.empty}</CardDescription></Card>
      ) : (
        <ul className="space-y-4">
          {p.certificates.map((c) => (
            <li key={c.serial}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold leading-tight break-words">{c.certification.title}</h2>
                    <CardDescription>
                      {all.myCerts.issued(day(c.issuedAt))} · {c.expiresAt ? all.myCerts.validUntil(day(c.expiresAt)) : all.myCerts.noExpiry}
                    </CardDescription>
                  </div>
                  <Badge>{all.labels.tier[c.certification.tier]}</Badge>
                </div>
                <p className="text-sm">{c.certification.description}</p>
                <p className="text-sm text-muted-foreground">
                  {c.labs.length > 0 ? `${all.verify.methodLabs} ${c.labs.join(', ')}.` : t.examOnly}
                </p>
                {c.framework && (
                  <details className="rounded-md border p-3 text-sm">
                    <summary className="cursor-pointer font-medium">{all.framework.title}</summary>
                    <div className="mt-3"><FrameworkView framework={c.framework} t={all.framework} /></div>
                  </details>
                )}
                <Link href={`/verify/${c.serial}`} className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-label={t.verifyLabel(c.certification.title)}>
                  {t.verify}
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t pt-4 text-xs text-muted-foreground">{t.notice}</p>
    </div>
  );
}
