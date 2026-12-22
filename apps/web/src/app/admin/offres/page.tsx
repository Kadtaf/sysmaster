import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { LIMITED_PLANS, type BillingCatalogDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';
import { AdminPlanLimits } from './admin-plan-limits';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.plans.title, robots: { index: false } };
}

export default async function AdminPlansPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/admin/offres');
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  let catalog: BillingCatalogDto | null;
  try {
    catalog = await apiGet<BillingCatalogDto>('/billing/plans');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const plans = (catalog?.plans ?? []).filter((p) => (LIMITED_PLANS as readonly string[]).includes(p.code));
  return <AdminPlanLimits plans={plans} paymentEnabled={catalog?.enabled ?? false} trialDays={catalog?.trialDays ?? 0} />;
}
