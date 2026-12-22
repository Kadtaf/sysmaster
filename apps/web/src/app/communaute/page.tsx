import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, EyeOff, Lock, MessageSquare } from 'lucide-react';
import type { CommunityCategoryDto, ThreadListDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { riskMeta, since } from '@/lib/labels';
import { serverAccessToken } from '@/lib/session';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.community.title };
}

type Search = { category?: string; q?: string; sort?: string; tag?: string; page?: string; kind?: string };
const SORTS = ['recent', 'unanswered', 'top'] as const;

function href(base: Search, change: Search) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, page: undefined, ...change })) if (v) params.set(k, v);
  const qs = params.toString();
  return qs ? `/communaute?${qs}` : '/communaute';
}

export default async function CommunityPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const token = await serverAccessToken();
  const query = new URLSearchParams();
  for (const k of ['category', 'q', 'sort', 'tag', 'page', 'kind'] as const) if (sp[k]) query.set(k, sp[k]!);
  let categories: CommunityCategoryDto[] | null;
  let list: ThreadListDto | null;
  try {
    [categories, list] = await Promise.all([
      apiGet<CommunityCategoryDto[]>('/community/categories'),
      apiGet<ThreadListDto>(`/community/threads?${query}`, token),
    ]);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const items = list?.items ?? [];
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const page = list?.page ?? 1;
  const sort = sp.sort ?? 'recent';
  const { t: all, locale } = await getI18n();
  const t = all.community;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            {t.lead}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/communaute/groupes" className={buttonVariants({ variant: 'outline' })}>{t.groups}</Link>
          <Link href="/communaute/mentorat" className={buttonVariants({ variant: 'outline' })}>{t.mentoring}</Link>
          <Link href="/communaute/nouveau?type=script" className={buttonVariants({ variant: 'outline' })}>{t.shareScript}</Link>
          <Link href="/communaute/nouveau" className={buttonVariants()}>{t.ask}</Link>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[14rem_1fr]">
        <nav aria-label={t.categories} className="space-y-1 text-sm">
          <Link href={href(sp, { category: undefined })} className={cn('block rounded-md px-3 py-2 hover:bg-muted', !sp.category && 'bg-muted font-medium')}>
            {t.allCategories}
          </Link>
          {(categories ?? []).map((c) => (
            <Link
              key={c.slug}
              href={href(sp, { category: c.slug })}
              title={c.description}
              className={cn('flex justify-between rounded-md px-3 py-2 hover:bg-muted', sp.category === c.slug && 'bg-muted font-medium')}
            >
              <span>{c.name}</span>
              <span className="text-muted-foreground">{c.threadCount}</span>
            </Link>
          ))}
        </nav>

        <section className="space-y-4" aria-label={t.topics}>
          <form action="/communaute" className="flex flex-wrap gap-2">
            {sp.category && <input type="hidden" name="category" value={sp.category} />}
            <input
              type="search"
              name="q"
              defaultValue={sp.q}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchLabel}
              className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm"
            />
            <select name="kind" defaultValue={sp.kind ?? ''} aria-label={t.type} className="rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">{t.allTypes}</option>
              {(['question', 'discussion', 'script_share', 'lab_share'] as const).map((k) => <option key={k} value={k}>{t.kinds[k]}</option>)}
            </select>
            <select name="sort" defaultValue={sort} aria-label={t.sortLabel} className="rounded-md border bg-background px-3 py-2 text-sm">
              {SORTS.map((s) => <option key={s} value={s}>{t.sorts[s]}</option>)}
            </select>
            <button type="submit" className={buttonVariants({ variant: 'outline' })}>{t.filter}</button>
          </form>
          {sp.tag && (
            <p className="text-sm">
              {t.tag} <Badge>{sp.tag}</Badge> <Link href={href(sp, { tag: undefined })} className="ml-2 underline">{t.removeTag}</Link>
            </p>
          )}

          {items.length === 0 ? (
            <Card><p className="text-sm text-muted-foreground">{t.empty}</p></Card>
          ) : (
            <ul className="space-y-3">
              {items.map((th) => (
                <li key={th.id}>
                  <Card className={cn('flex gap-4', th.hidden && 'opacity-70')}>
                    <div className="w-16 shrink-0 text-center text-sm text-muted-foreground">
                      <div className="text-lg font-semibold text-foreground">{th.score}</div>{t.votes(th.score)}
                      <div className={cn('mt-2 flex items-center justify-center gap-1', th.answered && 'font-medium text-emerald-700 dark:text-emerald-400')}>
                        {th.answered ? <CheckCircle2 className="size-4" aria-hidden /> : <MessageSquare className="size-4" aria-hidden />}
                        {th.postCount}
                        <span className="sr-only">{th.answered ? t.repliesAccepted : t.replies}</span>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/communaute/${th.id}`} className="font-semibold hover:underline">
                        {th.isLocked && <Lock className="mr-1 inline size-4" aria-label={t.locked} />}
                        {th.hidden && <EyeOff className="mr-1 inline size-4" aria-label={t.hiddenByModeration} />}
                        {th.title}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{th.excerpt}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge>{th.category.name}</Badge>
                        {th.kind !== 'question' && <Badge>{t.kinds[th.kind]}</Badge>}
                        {th.script && (
                          <>
                            <Badge>{t.scriptLanguages[th.script.language] ?? th.script.language}</Badge>
                            <Badge className={riskMeta[th.script.riskLevel].className}>{all.risk[th.script.riskLevel]}</Badge>
                            {th.script.reviewed && <Badge className="bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">{t.reviewed}</Badge>}
                          </>
                        )}
                        {th.lab && <Badge>{t.labPrefix(th.lab.title)}</Badge>}
                        {th.tags.map((tag) => (
                          <Link key={tag} href={href(sp, { tag })} className="rounded bg-muted px-1.5 py-0.5 hover:underline">#{tag}</Link>
                        ))}
                        <span className="ml-auto">{th.author.displayName} · {t.level(th.author.level)} · {since(th.lastActivityAt, locale)}</span>
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav aria-label={t.pages} className="flex items-center justify-between text-sm">
              {page > 1 ? <Link href={href(sp, { page: String(page - 1) })} className="underline">{t.previous}</Link> : <span />}
              <span className="text-muted-foreground">{t.pageOf(page, pages)}</span>
              {page < pages ? <Link href={href(sp, { page: String(page + 1) })} className="underline">{t.next}</Link> : <span />}
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
