import type { Metadata } from 'next';
import Link from 'next/link';
import type { LearningPathSummary } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.paths.title };
}

export default async function PathsPage() {
  const { locale, t } = await getI18n();
  let paths: LearningPathSummary[] | null;
  try {
    paths = await apiGet<LearningPathSummary[]>('/learning/paths');
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  return (
    <>
      <h1 className="text-3xl font-bold">{t.paths.heading}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {t.paths.lead}
        {t.paths.notSure}
        <Link href="/positionnement" className="link">{t.paths.placement}</Link>.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {(paths ?? []).map((p) => {
          const lang = p.contentLocale !== locale ? p.contentLocale : undefined;
          return (
          <Link key={p.slug} href={`/parcours/${p.slug}`} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Card className="h-full transition-colors hover:bg-muted/50">
            <div className="flex flex-wrap gap-2">
              <Badge>{t.labels.difficulty[p.difficulty]}</Badge>
              {p.estHours && <Badge>{t.labels.hours(p.estHours)}</Badge>}
            </div>
            <CardTitle className="mt-3" lang={lang}>{p.title}</CardTitle>
            <CardDescription lang={lang}>{p.summary}</CardDescription>
            <p className="mt-4 text-xs text-muted-foreground">
              <span lang={lang}>{p.career}</span> · {t.paths.courses(p.courseCount)}
            </p>
          </Card>
          </Link>
          );
        })}
      </div>
    </>
  );
}
