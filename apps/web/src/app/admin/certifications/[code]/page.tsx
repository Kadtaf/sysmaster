import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import type { AdminCertificationDetailDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { authOptions } from '@/lib/auth';
import { FrameworkEditor } from './framework-editor';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ code }, { t }] = await Promise.all([params, getI18n()]);
  return { title: t.admin.framework.title(code), robots: { index: false } };
}

export default async function AdminFrameworkPage({ params }: Props) {
  const { code } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.accessToken || session.error) redirect(`/connexion?callbackUrl=/admin/certifications/${encodeURIComponent(code)}`);
  if (!session.user?.roles?.some((r) => r === 'admin' || r === 'super_admin')) notFound();
  let detail: AdminCertificationDetailDto | null;
  try {
    detail = await apiGet<AdminCertificationDetailDto>(`/admin/certifications/${encodeURIComponent(code)}`, session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!detail) notFound();
  return <FrameworkEditor initial={detail} />;
}
