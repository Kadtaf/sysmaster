import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import type { AdminCouponDto, BillingCatalogDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';
import { AdminCoupons } from './admin-coupons';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.coupons.title, robots: { index: false } };
}

export default async function AdminCouponsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/admin/codes-promo');
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  let coupons: AdminCouponDto[] | null;
  let catalog: BillingCatalogDto | null;
  try {
    [coupons, catalog] = await Promise.all([
      apiGet<AdminCouponDto[]>('/admin/coupons', session.accessToken),
      apiGet<BillingCatalogDto>('/billing/plans'),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  return <AdminCoupons coupons={coupons ?? []} paymentEnabled={catalog?.enabled ?? false} />;
}
