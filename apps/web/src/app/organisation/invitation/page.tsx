import type { Metadata } from 'next';
import { serverAccessToken } from '@/lib/session';
import { getI18n } from '@/i18n/server';
import { AcceptInvitation } from './accept-invitation';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.org.invitationTitle, robots: { index: false } };
}

type Props = { searchParams: Promise<{ token?: string }> };

export default async function InvitationPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const signedIn = Boolean(await serverAccessToken());
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-bold">{t.org.invitation}</h1>
      <AcceptInvitation token={token ?? ''} signedIn={signedIn} />
    </div>
  );
}
