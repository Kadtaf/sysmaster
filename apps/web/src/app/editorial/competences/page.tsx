import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { SkillNodeDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { EDITORIAL_ROLES } from '@/lib/labels';
import { SkillGraphEditor } from './skill-graph-editor';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Graphe de compétences' };

export default async function SkillGraphPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/editorial/competences');
  const roles = session.user?.roles ?? [];
  if (!roles.some((r) => EDITORIAL_ROLES.includes(r))) {
    return (
      <Card>
        <CardTitle>Graphe de compétences</CardTitle>
        <CardDescription>Réservé aux auteurs, relecteurs et administrateurs.</CardDescription>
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
        <p className="text-sm"><Link href="/editorial" className="link">Rédaction</Link></p>
        <h1 className="text-3xl font-bold">Graphe de compétences</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Pour chaque compétence, ce qu’il vaut mieux connaître avant. Les apprenants voient en tête de chaque cours les
          cours qui enseignent ces prérequis (un conseil, rien n’est verrouillé). Une boucle est refusée, et chaque
          modification est inscrite au journal d’audit.
          {!canEdit && ' Seuls les relecteurs et administrateurs peuvent le modifier.'}
        </p>
      </div>
      <SkillGraphEditor skills={skills ?? []} canEdit={canEdit} />
    </div>
  );
}
