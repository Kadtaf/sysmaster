import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CourseDetail } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { LessonStatusIcon } from '@/components/lesson-status-icon';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Lock } from 'lucide-react';
import { Card, CardDescription } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { MarketplacePurchase } from '@/components/marketplace-purchase';
import { contentTranslation } from '@/lib/content-translation';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ achat?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).slug };
}

export default async function CoursePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { achat } = await searchParams;
  const token = await serverAccessToken();
  const { locale, t } = await getI18n();
  const lessonType = t.labels.lessonType as Record<string, string>;
  let course: CourseDetail | null;
  try {
    course = await apiGet<CourseDetail>(`/learning/courses/${encodeURIComponent(slug)}`, token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!course) notFound();
  const { lang, notice } = contentTranslation(locale, course.contentLocale, course.translation, t.labels.contentTranslation);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold" lang={lang}>{course.title}</h1>
        <p className="mt-2 max-w-3xl text-lg text-muted-foreground" lang={lang}>{course.summary}</p>
        {notice && <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{notice}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{t.labels.platform[course.platform]}</Badge>
          <Badge>{t.labels.difficulty[course.difficulty]}</Badge>
        </div>
        {!token && (
          <p className="mt-4 text-sm text-muted-foreground">
            {t.course.signInHint}
          </p>
        )}
      </header>

      {course.sale && <MarketplacePurchase sale={course.sale} kind="course" slug={course.slug} returned={achat === 'ok' ? 'ok' : achat === 'annule' ? 'annule' : null} />}

      {course.prerequisites.length > 0 && (
        <section aria-labelledby="prerequis">
          <Card>
            <h2 id="prerequis" className="text-lg font-semibold">{t.course.before}</h2>
            <CardDescription>
              {t.course.beforeText}
            </CardDescription>
            <ul className="mt-3 space-y-2">
              {course.prerequisites.map((p) => (
                <li key={p.slug} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {p.completed && <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />}
                  <Link href={`/cours/${p.slug}`} className="link">{p.title}</Link>
                  {p.completed === true && <span className="text-xs text-muted-foreground">{t.course.done}</span>}
                  <span className="text-xs text-muted-foreground">({p.skills.map((s) => s.name).join(', ')})</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {course.modules.map((m, mi) => (
        <section key={m.title} aria-labelledby={`module-${mi}`}>
          <h2 id={`module-${mi}`} className="text-xl font-semibold">{t.course.module(mi + 1, '')}<span lang={lang}>{m.title}</span></h2>
          <Card className="mt-3 p-0">
            <ol className="divide-y">
              {m.lessons.map((l) => (
                <li key={l.slug}>
                  <Link href={`/cours/${course.slug}/${l.slug}`} className="flex items-center gap-3 p-4 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {l.paywalled ? <Lock className="size-4 text-muted-foreground" aria-hidden /> : <LessonStatusIcon status={l.status} labels={t.labels.lessonStatus} />}
                    <span className={`flex-1 ${l.status === 'locked' || l.paywalled ? 'text-muted-foreground' : ''}`}>
                      <span lang={lang}>{l.title}</span>
                      {l.paywalled && <span className="sr-only">{t.course.reservedSr}</span>}
                    </span>
                    {l.paywalled && <Badge>{t.course.reserved}</Badge>}
                    <Badge>{lessonType[l.type] ?? l.type}</Badge>
                    {l.estMinutes && <span className="text-xs text-muted-foreground">{t.labels.minutes(l.estMinutes)}</span>}
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        </section>
      ))}
    </div>
  );
}
