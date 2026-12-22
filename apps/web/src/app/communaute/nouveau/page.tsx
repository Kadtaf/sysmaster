import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { CommunityCategoryDto, LabSummaryDto, ThreadKind } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { NewThreadForm } from './new-thread-form';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.community.newTitle };
}
const KIND_BY_TYPE: Record<string, ThreadKind> = { script: 'script_share', lab: 'lab_share', discussion: 'discussion' };

export default async function NewThreadPage({ searchParams }: { searchParams: Promise<{ category?: string; type?: string }> }) {
  const sp = await searchParams;
  if (!(await serverAccessToken())) redirect('/connexion?callbackUrl=/communaute/nouveau');
  let categories: CommunityCategoryDto[] | null;
  let labs: LabSummaryDto[] | null;
  try {
    [categories, labs] = await Promise.all([apiGet<CommunityCategoryDto[]>('/community/categories'), apiGet<LabSummaryDto[]>('/labs')]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const t = (await getI18n()).t.community;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t.newTitle}</h1>
        <p className="mt-2 text-muted-foreground">
          {t.newLead}
        </p>
      </div>
      <NewThreadForm
        categories={categories ?? []}
        initialCategory={sp.category}
        initialKind={KIND_BY_TYPE[sp.type ?? '']}
        labs={(labs ?? []).map((l) => ({ slug: l.slug, title: l.title }))}
      />
    </div>
  );
}
