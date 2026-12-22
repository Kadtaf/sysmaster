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

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mes diagnostics' };

const dateFmt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });

export default async function DiagnosticHistoryPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/diagnostic/historique');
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
        <p className="text-sm"><Link href="/diagnostic" className="link">Diagnostic</Link></p>
        <h1 className="text-3xl font-bold">Mes diagnostics</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Vos analyses des 30 derniers jours. Dites-nous quelle piste a résolu le problème : les relecteurs s’en servent pour
          ajuster le moteur (rien n’est modifié automatiquement). Votre retour figure dans l’export de vos données et disparaît
          avec elles.
        </p>
      </div>
      {list.length === 0 ? (
        <Card>
          <CardTitle>Aucun diagnostic récent</CardTitle>
          <CardDescription>
            <Link href="/diagnostic" className="link">Lancer un diagnostic</Link>
          </CardDescription>
        </Card>
      ) : (
        <ul className="space-y-4">
          {list.map((d) => (
            <li key={d.id}>
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle className="text-base">{d.description || 'Sans description'}</CardTitle>
                  <span className="text-xs text-muted-foreground">
                    {d.platform} · <time dateTime={d.createdAt}>{dateFmt.format(new Date(d.createdAt))}</time>
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pistes proposées : {d.hypotheses.map((h, i) => `${i + 1}. ${h.label}`).join(' · ')}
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
