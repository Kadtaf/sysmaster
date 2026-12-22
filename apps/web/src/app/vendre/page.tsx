import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import type { SellerStatusDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { getI18n } from '@/i18n/server';
import { SellerPanel } from './seller-panel';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.seller.title, robots: { index: false } };
}

type Props = { searchParams: Promise<{ versements?: string }> };

export default async function SellPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/vendre');
  const { versements } = await searchParams;
  let status: SellerStatusDto | null;
  try {
    status = await apiGet<SellerStatusDto>('/me/seller', session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!status) redirect('/connexion?callbackUrl=/vendre');
  const author = Boolean(session.user?.roles?.some((r) => r === 'author' || r === 'admin' || r === 'super_admin'));
  return <SellerPanel initial={status} author={author} returned={versements === 'retour' ? 'retour' : versements === 'relancer' ? 'relancer' : null} />;
}
