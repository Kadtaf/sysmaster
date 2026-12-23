import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CommandDetail, QuizSummaryDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { CommandReveal } from '@/components/command-reveal';
import { RiskBadge } from '@/components/risk-badge';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { apiGet, ApiUnavailableError } from '@/lib/api';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: slug };
}

/** lang : langue du contenu, quand la fiche n'est pas dans la langue de la page (WCAG 3.1.2). */
function Section({ title, lang, children }: { title: string; lang?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="text-sm leading-relaxed text-foreground/90" lang={lang}>{children}</div>
    </section>
  );
}

export default async function CommandPage({ params }: Props) {
  const { slug } = await params;
  const { t: all, locale } = await getI18n();
  const t = all.commands;
  let cmd: CommandDetail | null;
  try {
    cmd = await apiGet<CommandDetail>(`/kb/commands/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  if (!cmd) notFound();
  // Le quiz est un complément : s'il ne se charge pas, la fiche reste lisible.
  const quizzes = await apiGet<QuizSummaryDto[]>(`/quizzes?command=${encodeURIComponent(slug)}`).catch(() => null);

  // Avertissement de traduction : seulement si la page n'est pas en français.
  const lang = cmd.contentLocale !== locale ? cmd.contentLocale : undefined;
  const notice =
    locale === 'fr' ? '' : !cmd.translation ? t.notTranslated : cmd.translation.outdated ? t.translationOutdated : cmd.translation.reviewed ? '' : t.translatedUnreviewed;

  return (
    <article className="space-y-8">
      <header>
        <Link href="/commandes" className="text-sm text-muted-foreground hover:text-foreground">{t.back}</Link>
        <h1 className="mt-2 font-mono text-3xl font-bold">{cmd.name}</h1>
        <p className="mt-2 max-w-3xl text-lg text-muted-foreground" lang={lang}>{cmd.summary}</p>
        {notice && <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{notice}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{cmd.platform}{cmd.shell ? ` · ${cmd.shell}` : ''}</Badge>
          <Badge>{all.labels.difficulty[cmd.difficulty]}</Badge>
          <RiskBadge level={cmd.riskLevel} />
          {cmd.requiresAdmin && <Badge>{t.admin}</Badge>}
        </div>
      </header>

      {/* Ordre voulu : comprendre (pourquoi, quand, contexte) AVANT de voir la commande. */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card><Section title={t.why} lang={lang}>{cmd.why}</Section></Card>
        <Card><Section title={t.when} lang={lang}>{cmd.whenToUse}</Section></Card>
        <Card><Section title={t.context} lang={lang}>{cmd.context ?? '—'}</Section></Card>
      </div>

      <Section title={t.syntax} lang={lang}>
        <CommandReveal
          syntax={cmd.syntax}
          riskLevel={cmd.riskLevel}
          risks={cmd.risks}
          masked={cmd.maskedUntilRisksRead}
          copyAllowed={cmd.copyAllowed}
        />
      </Section>

      {cmd.parameters.length > 0 && (
        <Section title={t.parameters} lang={lang}>
          <ul className="divide-y rounded-lg border">
            {cmd.parameters.map((p) => (
              <li key={p.flag} className="flex flex-wrap items-center gap-3 p-3">
                <code className="font-mono font-semibold">{p.flag}</code>
                <span className="flex-1">{p.description}</span>
                <RiskBadge level={p.riskLevel} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {cmd.examples.length > 0 && (
        <Section title={t.examples} lang={lang}>
          <div className="space-y-4">
            {cmd.examples.map((ex) => (
              <div key={ex.title} className="rounded-lg border p-4">
                <p className="font-medium">
                  {ex.title} {ex.isRealCase && <Badge className="ml-2">{t.realCase}</Badge>}
                </p>
                <p className="mt-1 text-muted-foreground">{ex.explanation}</p>
                <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 font-mono text-slate-100">{ex.code}</pre>
              </div>
            ))}
          </div>
        </Section>
      )}

      {cmd.internals && <Section title={t.internals} lang={lang}>{cmd.internals}</Section>}
      {cmd.history && <Section title={t.history} lang={lang}>{cmd.history}</Section>}

      {cmd.commonErrors.length > 0 && (
        <Section title={t.commonErrors} lang={lang}>
          <ul className="space-y-3">
            {cmd.commonErrors.map((e) => (
              <li key={e.error} className="rounded-lg border p-3">
                <code className="block font-mono text-xs">{e.error}</code>
                <p className="mt-2"><strong>{t.cause}</strong> {e.cause}</p>
                <p><strong>{t.fix}</strong> {e.fix}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {cmd.bestPractices.length > 0 && (
        <Section title={t.bestPractices} lang={lang}>
          <ul className="list-disc space-y-1 pl-6">{cmd.bestPractices.map((b) => <li key={b}>{b}</li>)}</ul>
        </Section>
      )}

      {quizzes && quizzes.length > 0 && (
        <Section title={t.test} lang={lang}>
          <ul className="space-y-2">
            {quizzes.map((q) => (
              <li key={q.slug}>
                <Link href={`/quiz/${q.slug}`} className="font-semibold link">{q.title}</Link>
                <span className="text-muted-foreground"> · {t.questions(q.questionCount)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {cmd.alternatives.length > 0 && (
        <Section title={t.alternatives} lang={lang}>
          <ul className="space-y-2">
            {cmd.alternatives.map((a) => (
              <li key={a.slug}>
                <Link href={`/commandes/${a.slug}`} className="font-mono font-semibold link">{a.name}</Link>
                {' — '}{a.note}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {cmd.sources.length > 0 && (
        <Section title={t.sources} lang={lang}>
          <ul className="list-disc pl-6">
            {cmd.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} className="link" rel="noopener noreferrer" target="_blank">{s.title}</a>
                <span className="text-muted-foreground"> · {s.publisher}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
}
