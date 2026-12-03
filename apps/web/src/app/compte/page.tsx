import type { Metadata } from 'next';
import Link from 'next/link';
import type { EnrollmentDto, PrivacyStatusDto } from '@sysmaster/contracts';
import { ProgressBar } from '@/components/progress-bar';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ExternalLink } from 'lucide-react';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { accountSecurityUrl, authOptions } from '@/lib/auth';
import { PrivacyPanel } from './privacy-panel';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mon compte' };

interface Me {
  id: string;
  email: string;
  displayName: string;
  locale: string;
  createdAt: string;
  roles: string[];
  entitlements: { feature: string; value: unknown; source: string }[];
}

const roleLabels: Record<string, string> = {
  learner: 'Apprenant', mentor: 'Mentor', author: 'Auteur', reviewer: 'Relecteur',
  moderator: 'Modérateur', support: 'Support', admin: 'Administrateur', super_admin: 'Super administrateur',
};

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/compte');

  let me: Me | null;
  let enrollments: EnrollmentDto[] | null;
  let privacy: PrivacyStatusDto | null;
  try {
    [me, enrollments, privacy] = await Promise.all([
      apiGet<Me>('/me', session.accessToken),
      apiGet<EnrollmentDto[]>('/me/learning', session.accessToken),
      apiGet<PrivacyStatusDto>('/me/privacy', session.accessToken),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!me) redirect('/connexion?callbackUrl=/compte');

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Mon compte</h1>
      <Card>
        <CardTitle>{me.displayName}</CardTitle>
        <CardDescription>{me.email}</CardDescription>
        <div className="mt-4 flex flex-wrap gap-2">
          {me.roles.map((r) => <Badge key={r}>{roleLabels[r] ?? r}</Badge>)}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Membre depuis le {new Date(me.createdAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })}
        </p>
      </Card>

      <Card>
        <CardTitle>Mes parcours</CardTitle>
        {enrollments?.length ? (
          <ul className="mt-4 space-y-4">
            {enrollments.map((e) => (
              <li key={e.pathSlug}>
                <Link href={`/parcours/${e.pathSlug}`} className="font-medium hover:underline">{e.pathTitle}</Link>
                <div className="mt-1"><ProgressBar value={e.progressPct} label={e.completedAt ? 'Terminé' : 'Progression'} /></div>
              </li>
            ))}
          </ul>
        ) : (
          <CardDescription>
            Aucun parcours pour l&apos;instant. <Link href="/parcours" className="link">Choisir un parcours</Link>
          </CardDescription>
        )}
      </Card>

      <Card>
        <CardTitle>Mes organisations</CardTitle>
        <CardDescription>
          Licences d’entreprise ou d’école dont vous êtes membre, et ce qu’elles voient de votre progression.{' '}
          <Link href="/organisation" className="link">Voir mes organisations</Link>
          {me.roles.includes('admin') && (
            <>
              {' · '}
              <Link href="/admin/organisations" className="link">Administration des licences</Link>
              {' · '}
              <Link href="/admin/codes-promo" className="link">Codes promo</Link>
              {' · '}
              <Link href="/admin/offres" className="link">Plafonds des offres</Link>
              {' · '}
              <Link href="/admin/affiliation" className="link">Affiliation</Link>
              {' · '}
              <Link href="/admin/marketplace" className="link">Marketplace</Link>
            </>
          )}
        </CardDescription>
      </Card>

      <Card>
        <CardTitle>Affiliation</CardTitle>
        <CardDescription>
          Recommandez SysMaster avec votre lien d’invitation et touchez une commission sur les abonnements de vos filleuls.{' '}
          <Link href="/affiliation" className="link">Mon affiliation</Link>
        </CardDescription>
      </Card>

      {(me.roles.includes('author') || me.roles.includes('admin')) && (
        <Card>
          <CardTitle>Vendre mes cours et mes labs</CardTitle>
          <CardDescription>
            Proposez les cours et les labs que vous avez écrits sur la marketplace et touchez une part de chaque vente.{' '}
            <Link href="/vendre" className="link">Mon espace vendeur</Link>
          </CardDescription>
        </Card>
      )}

      <Card>
        <CardTitle>Sécurité</CardTitle>
        <CardDescription>
          Mot de passe, double authentification (TOTP) et passkeys se gèrent dans l&apos;espace sécurité. Une passkey
          remplace le mot de passe : elle ne peut pas être hameçonnée, car elle ne fonctionne que sur le vrai site.
        </CardDescription>
        <a href={accountSecurityUrl} className={`${buttonVariants({ variant: 'outline' })} mt-4`} target="_blank" rel="noopener noreferrer">
          Gérer la sécurité du compte <ExternalLink className="size-4" aria-hidden />
        </a>
      </Card>

      {privacy && (
        <Card>
          <CardTitle>Mes données personnelles</CardTitle>
          <CardDescription>
            Vos droits RGPD : accès, portabilité et effacement. Les détails sont dans la{' '}
            <Link href="/confidentialite" className="link">politique de confidentialité</Link>.
          </CardDescription>
          <PrivacyPanel status={privacy} />
        </Card>
      )}

      <Card>
        <CardTitle>Droits de l&apos;offre</CardTitle>
        {me.entitlements.length === 0 ? (
          <CardDescription>
            Offre, factures et résiliation : <Link href="/abonnement" className="link">Mon abonnement</Link>.
          </CardDescription>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {me.entitlements.map((e) => (
              <li key={e.feature}><code className="font-mono">{e.feature}</code> : {JSON.stringify(e.value)}</li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
