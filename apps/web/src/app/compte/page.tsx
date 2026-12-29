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
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { PrivacyPanel } from './privacy-panel';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.title };
}

interface Me {
  id: string;
  email: string;
  displayName: string;
  locale: string;
  createdAt: string;
  roles: string[];
  entitlements: { feature: string; value: unknown; source: string }[];
}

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
  const { t: all, locale } = await getI18n();
  const t = all.account;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <Card>
        <CardTitle>{me.displayName}</CardTitle>
        <CardDescription>{me.email}</CardDescription>
        <div className="mt-4 flex flex-wrap gap-2">
          {me.roles.map((r) => <Badge key={r}>{t.roles[r] ?? r}</Badge>)}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {t.memberSince(new Date(me.createdAt).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'long' }))}
        </p>
      </Card>

      <Card>
        <CardTitle>{t.myPaths}</CardTitle>
        {enrollments?.length ? (
          <ul className="mt-4 space-y-4">
            {enrollments.map((e) => (
              <li key={e.pathSlug}>
                <Link href={`/parcours/${e.pathSlug}`} className="font-medium hover:underline">{e.pathTitle}</Link>
                <div className="mt-1"><ProgressBar value={e.progressPct} label={e.completedAt ? t.completed : t.progress} /></div>
              </li>
            ))}
          </ul>
        ) : (
          <CardDescription>
            {t.noPath} <Link href="/parcours" className="link">{t.choosePath}</Link>
          </CardDescription>
        )}
      </Card>

      <Card>
        <CardTitle>{t.orgs}</CardTitle>
        <CardDescription>
          {t.orgsLead}{' '}
          <Link href="/organisation" className="link">{t.seeOrgs}</Link>
          {me.roles.includes('admin') && (
            <>
              {' · '}
              <Link href="/admin/organisations" className="link">{t.adminLicences}</Link>
              {' · '}
              <Link href="/admin/codes-promo" className="link">{t.adminCoupons}</Link>
              {' · '}
              <Link href="/admin/offres" className="link">{t.adminPlans}</Link>
              {' · '}
              <Link href="/admin/affiliation" className="link">{t.adminAffiliation}</Link>
              {' · '}
              <Link href="/admin/marketplace" className="link">{t.adminMarketplace}</Link>
              {' · '}
              <Link href="/admin/certifications" className="link">{t.adminCertifications}</Link>
              {' · '}
              <Link href="/admin/journal" className="link">{t.adminAudit}</Link>
            </>
          )}
        </CardDescription>
      </Card>

      <Card>
        <CardTitle>{t.affiliation}</CardTitle>
        <CardDescription>
          {t.affiliationLead}{' '}
          <Link href="/affiliation" className="link">{t.myAffiliation}</Link>
        </CardDescription>
      </Card>

      {(me.roles.includes('author') || me.roles.includes('admin')) && (
        <Card>
          <CardTitle>{t.sell}</CardTitle>
          <CardDescription>
            {t.sellLead}{' '}
            <Link href="/vendre" className="link">{t.sellerSpace}</Link>
          </CardDescription>
        </Card>
      )}

      <Card>
        <CardTitle>{t.security}</CardTitle>
        <CardDescription>
          {t.securityLead}
        </CardDescription>
        <a href={accountSecurityUrl} className={`${buttonVariants({ variant: 'outline' })} mt-4`} target="_blank" rel="noopener noreferrer">
          {t.manageSecurity} <ExternalLink className="size-4" aria-hidden />
        </a>
      </Card>

      {privacy && (
        <Card>
          <CardTitle>{t.data}</CardTitle>
          <CardDescription>
            {t.dataLead}{' '}
            <Link href="/confidentialite" className="link">{t.privacyPolicy}</Link>.
          </CardDescription>
          <PrivacyPanel status={privacy} />
        </Card>
      )}

      <Card>
        <CardTitle>{t.entitlements}</CardTitle>
        {me.entitlements.length === 0 ? (
          <CardDescription>
            {t.entitlementsLead} <Link href="/abonnement" className="link">{t.mySubscription}</Link>.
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
