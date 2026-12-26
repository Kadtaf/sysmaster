import type { Metadata } from 'next';
import Link from 'next/link';
import type { CertificationDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Certifications' };

export default async function CertificationsPage() {
  const token = await serverAccessToken();
  let certs: CertificationDto[] | null;
  try {
    certs = await apiGet<CertificationDto[]>('/certifications', token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const { t: all } = await getI18n();
  const t = all.certs;
  return (
    <>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {t.lead}
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {(certs ?? []).map((c) => (
          <Link key={c.code} href={`/certifications/${c.code}`} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="h-full transition-colors hover:bg-muted/50">
              <div className="flex flex-wrap gap-2">
                <Badge>{all.labels.tier[c.tier]} · {all.labels.difficulty[c.level]}</Badge>
                {c.me?.certificate?.status === 'valid' && <Badge>{t.obtained}</Badge>}
                {!c.exam.available && <Badge>{t.soon}</Badge>}
              </div>
              <CardTitle className="mt-3">{c.title}</CardTitle>
              <CardDescription>{c.description}</CardDescription>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
