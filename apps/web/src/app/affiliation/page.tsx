import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import type { AffiliateStatusDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { getI18n } from '@/i18n/server';
import { AffiliatePanel } from './affiliate-panel';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.affiliation.title, robots: { index: false } };
}

type Props = { searchParams: Promise<{ versements?: string }> };

export default async function AffiliationPage({ searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect('/connexion?callbackUrl=/affiliation');
  const { versements } = await searchParams;
  let status: AffiliateStatusDto | null;
  try {
    status = await apiGet<AffiliateStatusDto>('/me/affiliate', session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!status) redirect('/connexion?callbackUrl=/affiliation');
  return <AffiliatePanel initial={status} returned={versements === 'retour' ? 'retour' : versements === 'relancer' ? 'relancer' : null} />;
}
