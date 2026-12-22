import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import type { AdminProductDto, AdminSellerDto, MarketplaceProgramDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';
import { AdminMarketplace } from './admin-marketplace';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.marketplace.metaTitle, robots: { index: false } };
}

export default async function AdminMarketplacePage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/admin/marketplace');
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  let products: AdminProductDto[] | null;
  let sellers: AdminSellerDto[] | null;
  let program: MarketplaceProgramDto | null;
  try {
    [products, sellers, program] = await Promise.all([
      apiGet<AdminProductDto[]>('/admin/marketplace/products', session.accessToken),
      apiGet<AdminSellerDto[]>('/admin/marketplace/sellers', session.accessToken),
      apiGet<MarketplaceProgramDto>('/marketplace/program'),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!program) throw new Error((await getI18n()).t.admin.marketplace.unreadable);
  return <AdminMarketplace products={products ?? []} sellers={sellers ?? []} program={program} />;
}
