import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { RevisionSummaryDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { EDITORIAL_ROLES, revisionStatusClass } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { NewRevision } from './new-revision';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.editorial.title };
}

export default async function EditorialPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/editorial');
  const { t: all, locale } = await getI18n();
  const t = all.editorial;
  const roles = session.user?.roles ?? [];
  if (!roles.some((r) => EDITORIAL_ROLES.includes(r))) {
    return (
      <Card>
        <CardTitle>{t.restrictedTitle}</CardTitle>
        <CardDescription>{t.restricted}</CardDescription>
      </Card>
    );
  }

  let revisions: RevisionSummaryDto[] | null;
  try {
    revisions = await apiGet<RevisionSummaryDto[]>('/editorial/revisions', session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const canWrite = roles.some((r) => ['author', 'admin', 'super_admin'].includes(r));
  const isReviewer = roles.some((r) => ['reviewer', 'admin', 'super_admin'].includes(r));
  const list = revisions ?? [];
  const toReview = list.filter((r) => r.status === 'in_review');
  const others = list.filter((r) => r.status !== 'in_review');

  const Row = ({ r }: { r: RevisionSummaryDto }) => (
    <li>
      <Link href={`/editorial/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 hover:bg-muted">
        <span className={cn('rounded px-2 py-0.5 text-xs font-medium', revisionStatusClass[r.status])}>
          {t.status[r.status] ?? r.status}
        </span>
        <span className="font-medium">{r.title || t.untitled}</span>
        <code className="font-mono text-xs text-muted-foreground">{r.key || '—'}</code>
        <span className="text-xs text-muted-foreground">
          {t.kinds[r.kind]?.label ?? r.kind} · {r.isNew ? t.creation : t.modification}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          {r.author} · {new Date(r.updatedAt).toLocaleDateString(INTL_LOCALE[locale])}
        </span>
      </Link>
    </li>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
        <p className="mt-2 text-sm">
          <Link href="/editorial/competences" className="link">{t.skillGraphLink}</Link>{t.skillGraphText}
        </p>
        {isReviewer && (
          <p className="mt-1 text-sm">
            <Link href="/editorial/calibration" className="link">{t.calibrationLink}</Link>{t.calibrationText}
          </p>
        )}
      </div>

      {canWrite && <NewRevision />}

      {isReviewer && (
        <Card>
          <CardTitle>{t.toReview(toReview.length)}</CardTitle>
          {toReview.length ? (
            <ul className="mt-3 space-y-1">{toReview.map((r) => <Row key={r.id} r={r} />)}</ul>
          ) : (
            <CardDescription>{t.noneToReview}</CardDescription>
          )}
        </Card>
      )}

      <Card>
        <CardTitle>{isReviewer ? t.allRevisions : t.myRevisions}</CardTitle>
        {others.length ? (
          <ul className="mt-3 space-y-1">{others.map((r) => <Row key={r.id} r={r} />)}</ul>
        ) : (
          <CardDescription>{t.noRevisions}</CardDescription>
        )}
      </Card>
    </div>
  );
}
