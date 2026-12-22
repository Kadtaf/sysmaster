import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { PracticeQuizDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { MarketplacePurchase } from '@/components/marketplace-purchase';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';
import { serverAccessToken } from '@/lib/session';
import { QuizRunner } from './quiz-runner';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ achat?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, { t }] = await Promise.all([params, getI18n()]);
  return { title: t.quiz.metaTitle(slug) };
}

export default async function QuizPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { achat } = await searchParams;
  let quiz: PracticeQuizDto | null;
  try {
    quiz = await apiGet<PracticeQuizDto>(`/quizzes/${encodeURIComponent(slug)}`, await serverAccessToken());
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!quiz) notFound();
  const t = (await getI18n()).t.quiz;
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{quiz.title}</h1>
        <p className="text-sm text-muted-foreground">
          {t.lead}
          {quiz.questions.length < quiz.questionCount && t.preview(quiz.questions.length, quiz.questionCount)}
          {quiz.commandSlug && (
            <>{t.linkedSheet}<Link href={`/commandes/${quiz.commandSlug}`} className="link">{quiz.commandSlug}</Link>.</>
          )}
        </p>
      </header>
      {quiz.sale && (
        <MarketplacePurchase sale={quiz.sale} kind="quiz" slug={quiz.slug} returned={achat === 'ok' ? 'ok' : achat === 'annule' ? 'annule' : null} />
      )}
      <QuizRunner quiz={quiz} />
    </article>
  );
}
