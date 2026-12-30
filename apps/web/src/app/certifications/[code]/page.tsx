import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CertificationDto } from '@sysmaster/contracts';
import { CheckCircle2, Circle } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { FrameworkView } from '@/components/certificates/framework-view';
import { Badge } from '@/components/ui/badge';
import { Card, CardTitle } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { ExamPanel } from './exam-panel';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ code: string }>; searchParams?: Promise<{ paiement?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ code }, { t }] = await Promise.all([params, getI18n()]);
  return { title: t.certs.metaTitle(code) };
}

export default async function CertificationPage({ params, searchParams }: Props) {
  const { code } = await params;
  const paiement = (await searchParams)?.paiement;
  const token = await serverAccessToken();
  let c: CertificationDto | null;
  try {
    c = await apiGet<CertificationDto>(`/certifications/${encodeURIComponent(code)}`, token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!c) notFound();
  const minutes = Math.round(c.exam.timeLimitS / 60);
  const { t: all, locale } = await getI18n();
  const t = all.certs;

  return (
    <article className="space-y-8">
      <header>
        <Link href="/certifications" className="text-sm text-muted-foreground hover:text-foreground">← Certifications</Link>
        <h1 className="mt-2 text-3xl font-bold">{c.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{all.labels.tier[c.tier]} · {all.labels.difficulty[c.level]}</Badge>
          <Badge>{c.validityMonths ? t.validYears(c.validityMonths / 12) : t.noExpiry}</Badge>
          {c.payment.required && (
            <Badge>
              {t.examPrice(formatPrice(c.payment.amountCents, 'EUR', INTL_LOCALE[locale]))}
              {c.payment.discountPct > 0 ? t.discount(c.payment.discountPct) : ''}
            </Badge>
          )}
        </div>
        <p className="mt-4 max-w-2xl text-muted-foreground">{c.description}</p>
      </header>

      <Card className="space-y-3">
        <CardTitle>{t.requirements}</CardTitle>
        <ul className="space-y-2 text-sm">
          {c.requirements.map((r) => (
            <li key={`${r.kind}-${r.ref}`} className="flex items-start gap-2">
              {r.met ? <CheckCircle2 className="mt-0.5 size-4 text-green-600" aria-label={t.met} /> : <Circle className="mt-0.5 size-4 text-muted-foreground" aria-label={t.todo} />}
              <span>
                {r.kind === 'lab' ? (r.withoutHints ? t.passLabUnaided : t.passLab) : t.holdCert}
                <Link href={r.kind === 'lab' ? `/labs/${r.ref}` : `/certifications/${r.ref}`} className="font-medium underline">{r.title}</Link>
              </span>
            </li>
          ))}
          <li className="flex items-start gap-2">
            <Circle className="mt-0.5 size-4 text-muted-foreground" aria-hidden />
            <span>
              {t.passExam(c.exam.questionCount, minutes, c.exam.passScore, c.exam.retryAfterHours)}
            </span>
          </li>
        </ul>
      </Card>

      {c.framework && (
        <Card className="space-y-3">
          <CardTitle>{all.framework.title}</CardTitle>
          <FrameworkView framework={c.framework} t={all.framework} />
        </Card>
      )}

      {paiement === 'ok' && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-100">
          {t.paidOk}
        </p>
      )}
      {paiement === 'offert' && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-100">
          {t.paidFree}
        </p>
      )}
      {paiement === 'annule' && <p role="status" className="rounded-md border p-3 text-sm">{t.paidCancel}</p>}

      {!c.exam.available ? (
        <p className="text-sm text-muted-foreground">{t.examClosed}</p>
      ) : !c.me ? (
        <p className="text-sm">
          <Link href="/connexion" className="underline">{t.signIn}</Link>{t.signInTail}
        </p>
      ) : (
        <ExamPanel certification={c} />
      )}
    </article>
  );
}
