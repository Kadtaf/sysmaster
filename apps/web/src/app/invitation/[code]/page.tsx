import type { Metadata } from 'next';
import type { InvitationDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { serverAccessToken } from '@/lib/session';
import { getI18n } from '@/i18n/server';
import { ClaimInvitation } from './claim-invitation';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.referral.title, robots: { index: false } };
}

type Props = { params: Promise<{ code: string }> };

export default async function ReferralInvitationPage({ params }: Props) {
  const { code } = await params;
  let invitation: InvitationDto | null;
  try {
    invitation = await apiGet<InvitationDto>(`/invitations/${encodeURIComponent(code)}`);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const signedIn = Boolean(await serverAccessToken());
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-bold">{t.referral.title}</h1>
      <ClaimInvitation invitation={invitation ?? { code, valid: false, invitedBy: null }} signedIn={signedIn} />
    </div>
  );
}
