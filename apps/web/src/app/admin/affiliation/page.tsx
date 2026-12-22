import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import type { AdminAffiliateDto, AffiliateProgramDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';
import { AdminAffiliates } from './admin-affiliates';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.affiliates.metaTitle, robots: { index: false } };
}

export default async function AdminAffiliationPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/admin/affiliation');
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  let affiliates: AdminAffiliateDto[] | null;
  let program: AffiliateProgramDto | null;
  try {
    [affiliates, program] = await Promise.all([
      apiGet<AdminAffiliateDto[]>('/admin/affiliates', session.accessToken),
      apiGet<AffiliateProgramDto>('/affiliate-program'),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!program) throw new Error((await getI18n()).t.admin.affiliates.unreadable);
  return <AdminAffiliates affiliates={affiliates ?? []} program={program} />;
}
