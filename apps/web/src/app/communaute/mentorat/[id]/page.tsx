import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { MentorDto, MentorshipDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { MessagesPanel } from '../../messages-panel';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.community.mentoring };
}

export default async function MentorshipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await serverAccessToken();
  if (!token) redirect(`/connexion?callbackUrl=/communaute/mentorat/${id}`);
  let mine: { mentor: MentorDto | null; items: MentorshipDto[] } | null;
  try {
    mine = await apiGet('/community/mentorships', token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const m = mine?.items.find((x) => x.id === id);
  if (!m || m.status === 'declined') notFound();
  const t = (await getI18n()).t.community;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/communaute/mentorat" className="text-sm text-muted-foreground hover:text-foreground">← {t.mentoring}</Link>
      <div>
        <Badge>{t.mentorshipStatus[m.status]}</Badge>
        <h1 className="mt-2 text-2xl font-bold">{m.topic}</h1>
        <p className="text-muted-foreground">{m.role === 'mentor' ? t.youMentor(m.other.displayName) : t.yourMentor(m.other.displayName)}</p>
      </div>
      <Card>
        {m.status !== 'active' && <CardDescription className="mb-4">{t.notActive}</CardDescription>}
        <MessagesPanel path={`/community/mentorships/${m.id}/messages`} emptyText={t.mentorshipEmpty} />
      </Card>
    </div>
  );
}
