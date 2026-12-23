import type { Metadata } from 'next';
import Link from 'next/link';
import { COMMAND_PLATFORMS, COMMAND_SEARCH_LIMIT, type CommandSummary } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { RiskBadge } from '@/components/risk-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.commands.title };
}

export default async function CommandsPage({ searchParams }: { searchParams: Promise<{ q?: string; platform?: string }> }) {
  const { q = '', platform: wanted = '' } = await searchParams;
  const { t: all, locale } = await getI18n();
  const t = all.commands;
  const platformLabel = all.labels.platform as Record<string, string>;
  const platform = (COMMAND_PLATFORMS as readonly string[]).includes(wanted) ? wanted : '';
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (platform) params.set('platform', platform);
  const qs = params.toString();
  let commands: CommandSummary[] | null;
  try {
    commands = await apiGet<CommandSummary[]>(`/kb/commands${qs ? `?${qs}` : ''}`);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  return (
    <>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="mt-2 text-muted-foreground">{t.lead}</p>
      {t.contentInFrench && <p className="mt-2 text-sm text-muted-foreground">{t.contentInFrench}</p>}
      <form className="mt-6 flex max-w-2xl flex-wrap gap-2" role="search">
        <label htmlFor="q" className="sr-only">{t.search}</label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder={t.placeholder}
          className="h-10 min-w-0 flex-1 rounded-md border bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <label htmlFor="platform" className="sr-only">{t.platform}</label>
        <select
          id="platform"
          name="platform"
          defaultValue={platform}
          className="h-10 rounded-md border bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="">{t.allPlatforms}</option>
          {COMMAND_PLATFORMS.map((p) => (
            <option key={p} value={p}>{platformLabel[p]}</option>
          ))}
        </select>
        <Button type="submit">{t.submit}</Button>
      </form>
      <ul className="mt-8 grid gap-3 md:grid-cols-2">
        {(commands ?? []).map((c) => (
          <li key={c.slug}>
            <Link href={`/commandes/${c.slug}`} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
              <Card className="h-full transition-colors hover:bg-muted/50">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-base font-semibold">{c.name}</code>
                  <Badge>{platformLabel[c.platform] ?? c.platform}</Badge>
                  <RiskBadge level={c.riskLevel} />
                </div>
                <CardDescription className="mt-2" lang={c.contentLocale !== locale ? c.contentLocale : undefined}>{c.summary}</CardDescription>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      {commands?.length === 0 && <p className="mt-8 text-muted-foreground">{t.none}</p>}
      {commands?.length === COMMAND_SEARCH_LIMIT && (
        <p className="mt-6 text-muted-foreground">
          {t.limited(COMMAND_SEARCH_LIMIT)}
        </p>
      )}
    </>
  );
}
