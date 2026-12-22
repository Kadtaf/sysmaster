import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Lock, Target } from 'lucide-react';
import type { LessonDetail } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Markdown } from '@/components/markdown';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { apiGet, ApiUnavailableError, PaymentRequiredError } from '@/lib/api';
import { formatPrice } from '@/lib/billing';
import { INTL_LOCALE } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { CompleteLesson } from './complete-lesson';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string; lecon: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).lecon };
}

export default async function LessonPage({ params }: Props) {
  const { slug, lecon } = await params;
  const token = await serverAccessToken();
  const { locale, t } = await getI18n();
  let lesson: LessonDetail | null;
  try {
    lesson = await apiGet<LessonDetail>(`/learning/courses/${encodeURIComponent(slug)}/lessons/${encodeURIComponent(lecon)}`, token);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    if (e instanceof PaymentRequiredError) {
      const price = typeof e.body.priceCents === 'number' ? formatPrice(e.body.priceCents, 'EUR', INTL_LOCALE[locale]) : '';
      return (
        <div className="mx-auto max-w-xl space-y-4">
          <h1 className="text-2xl font-bold">{t.lesson.reservedTitle}</h1>
          <Card className="space-y-3">
            <CardTitle className="flex items-center gap-2"><Lock className="size-5" aria-hidden /> {t.lesson.soldTitle}</CardTitle>
            <CardDescription>
              {t.lesson.soldText(price)}
            </CardDescription>
            <Link href={`/cours/${encodeURIComponent(slug)}#achat`} className={buttonVariants()}>{t.lesson.seeCourse}</Link>
          </Card>
        </div>
      );
    }
    throw e;
  }
  if (!lesson) notFound();

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <header>
        <Link href={`/cours/${lesson.courseSlug}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← {lesson.courseTitle} · {lesson.moduleTitle}
        </Link>
        <h1 className="mt-2 text-3xl font-bold">{lesson.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{(t.labels.lessonType as Record<string, string>)[lesson.type] ?? lesson.type}</Badge>
          {lesson.estMinutes && <Badge>{t.labels.minutes(lesson.estMinutes)}</Badge>}
        </div>
      </header>

      {lesson.objectives.length > 0 && (
        <Card className="bg-muted/40">
          <p className="flex items-center gap-2 font-medium"><Target className="size-4 text-primary" aria-hidden /> {t.lesson.objectives}</p>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-sm">
            {lesson.objectives.map((o) => <li key={o}>{o}</li>)}
          </ul>
        </Card>
      )}

      <Markdown>{lesson.contentMd}</Markdown>

      <CompleteLesson
        lessonId={lesson.id}
        courseSlug={lesson.courseSlug}
        status={lesson.status}
        blockedBy={lesson.blockedBy}
        next={lesson.next}
        signedIn={Boolean(token)}
      />

      <nav className="flex justify-between gap-4 border-t pt-6 text-sm" aria-label={t.lesson.neighbours}>
        {lesson.previous ? (
          <Link href={`/cours/${lesson.courseSlug}/${lesson.previous.slug}`} className="hover:underline">← {lesson.previous.title}</Link>
        ) : <span />}
        {lesson.next && (
          <Link href={`/cours/${lesson.courseSlug}/${lesson.next.slug}`} className="text-right hover:underline">{lesson.next.title} →</Link>
        )}
      </nav>
    </article>
  );
}
