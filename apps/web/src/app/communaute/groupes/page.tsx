import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, Users } from 'lucide-react';
import type { StudyGroupDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { serverAccessToken } from '@/lib/session';
import { getI18n } from '@/i18n/server';
import { GroupActions } from './group-actions';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.community.groups };
}

export default async function GroupsPage() {
  const token = await serverAccessToken();
  let groups: StudyGroupDto[] | null;
  try {
    groups = await apiGet<StudyGroupDto[]>('/community/groups', token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const t = (await getI18n()).t.community;
  return (
    <div className="space-y-8">
      <div>
        <Link href="/communaute" className="text-sm text-muted-foreground hover:text-foreground">← {t.title}</Link>
        <h1 className="mt-2 text-3xl font-bold">{t.groups}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t.groupsLead}
        </p>
      </div>
      {token && <GroupActions />}
      {(groups ?? []).length === 0 ? (
        <Card><CardDescription>{t.noGroup}</CardDescription></Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {(groups ?? []).map((g) => (
            <li key={g.id}>
              <Link href={`/communaute/groupes/${g.id}`} className="block h-full rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="h-full space-y-2 transition-colors hover:bg-muted/50">
                  <div className="flex flex-wrap gap-2">
                    {g.me?.member && <Badge>{g.me.owner ? t.youLead : t.member}</Badge>}
                    {!g.isPublic && <Badge><Lock className="mr-1 size-3" aria-hidden />{t.private}</Badge>}
                    <Badge><Users className="mr-1 size-3" aria-hidden />{g.memberCount} / {g.maxMembers}</Badge>
                  </div>
                  <CardTitle>{g.name}</CardTitle>
                  {g.goal && <p className="text-sm font-medium">{t.goal(g.goal)}</p>}
                  {g.description && <CardDescription className="line-clamp-3">{g.description}</CardDescription>}
                  <p className="text-xs text-muted-foreground">{t.ledBy(g.owner)}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
