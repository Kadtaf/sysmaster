import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { SkillNodeDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { getI18n } from '@/i18n/server';
import { EDITORIAL_ROLES } from '@/lib/labels';
import { SkillGraphEditor } from './skill-graph-editor';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.editorial.skills.title };
}

export default async function SkillGraphPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/editorial/competences');
  const { t: all } = await getI18n();
  const t = all.editorial.skills;
  const roles = session.user?.roles ?? [];
  if (!roles.some((r) => EDITORIAL_ROLES.includes(r))) {
    return (
      <Card>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{all.editorial.restrictedShort}</CardDescription>
      </Card>
    );
  }
  let skills: SkillNodeDto[] | null;
  try {
    skills = await apiGet<SkillNodeDto[]>('/learning/skills');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const canEdit = roles.some((r) => ['reviewer', 'admin', 'super_admin'].includes(r));
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm"><Link href="/editorial" className="link">{all.editorial.title}</Link></p>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t.lead}
          {!canEdit && t.readOnly}
        </p>
      </div>
      <SkillGraphEditor skills={skills ?? []} canEdit={canEdit} />
    </div>
  );
}
