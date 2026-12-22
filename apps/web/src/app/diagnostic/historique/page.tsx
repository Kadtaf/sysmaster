import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { DiagnosticSessionSummaryDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { SessionFeedback } from '../session-feedback';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.diagnostic.history.title };
}

export default async function DiagnosticHistoryPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/diagnostic/historique');
  const { locale, t } = await getI18n();
  const h = t.diagnostic.history;
  const dateFmt = new Intl.DateTimeFormat(INTL_LOCALE[locale], { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });
  let sessions: DiagnosticSessionSummaryDto[] | null;
  try {
    sessions = await apiGet<DiagnosticSessionSummaryDto[]>('/diagnostic/sessions', session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const list = sessions ?? [];
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm"><Link href="/diagnostic" className="link">{t.diagnostic.title}</Link></p>
        <h1 className="text-3xl font-bold">{h.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {h.lead}
        </p>
      </div>
      {list.length === 0 ? (
        <Card>
          <CardTitle>{h.emptyTitle}</CardTitle>
          <CardDescription>
            <Link href="/diagnostic" className="link">{h.start}</Link>
          </CardDescription>
        </Card>
      ) : (
        <ul className="space-y-4">
          {list.map((d) => (
            <li key={d.id}>
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle className="text-base">{d.description || h.noDescription}</CardTitle>
                  <span className="text-xs text-muted-foreground">
                    {d.platform} · <time dateTime={d.createdAt}>{dateFmt.format(new Date(d.createdAt))}</time>
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {h.proposed}{d.hypotheses.map((h, i) => `${i + 1}. ${h.label}`).join(' · ')}
                </p>
                <div className="mt-3">
                  <SessionFeedback sessionId={d.id} hypotheses={d.hypotheses} token={session.accessToken} initial={d.feedback} open={d.feedbackOpen} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
