import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { CalibrationReportDto, CalibrationSuggestionDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { INTL_LOCALE, type Locale } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import type { Messages } from '@/i18n/messages';
import { ReviseCause } from './revise-cause';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.editorial.calibration.title };
}

const PLATFORMS = [
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'docker', label: 'Docker' },
] as const;
const PERIODS = [30, 90, 180, 365] as const;
const REVIEW_ROLES = ['reviewer', 'admin', 'super_admin'];

const pct = (x: number | null, locale: Locale) => (x === null ? '—' : locale === 'en' ? `${Math.round(x * 100)}%` : `${Math.round(x * 100)} %`);
const numFor = (locale: Locale) => (x: number) => x.toLocaleString(INTL_LOCALE[locale], { maximumFractionDigits: 3 });

function Suggestion({ s, t, locale }: { s: CalibrationSuggestionDto; t: Messages['editorial']['calibration']; locale: Locale }) {
  const num = numFor(locale);
  const what =
    s.kind === 'prior'
      ? t.suggestPrior(num(s.current ?? 0), num(s.suggested))
      : s.kind === 'likelihood'
        ? t.suggestRule(s.symptom?.label ?? '', num(s.current ?? 0), num(s.suggested))
        : t.suggestNewRule(s.symptom?.label ?? '', num(s.suggested));
  return (
    <li>
      <span className="font-medium">{what}</span>
      <span className="text-muted-foreground"> — {s.reason} ({t.sample(s.sample)})</span>
    </li>
  );
}

export default async function CalibrationPage({ searchParams }: { searchParams: Promise<{ platform?: string; days?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/editorial/calibration');
  const { t: all, locale } = await getI18n();
  const t = all.editorial.calibration;
  const num = numFor(locale);
  const roles = session.user?.roles ?? [];
  if (!roles.some((r) => REVIEW_ROLES.includes(r))) {
    return (
      <Card>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{all.editorial.reviewersOnly}</CardDescription>
      </Card>
    );
  }
  const params = await searchParams;
  const platform = PLATFORMS.find((p) => p.value === params.platform)?.value ?? 'windows';
  const days = PERIODS.find((d) => String(d) === params.days) ?? 180;

  let report: CalibrationReportDto | null;
  try {
    report = await apiGet<CalibrationReportDto>(`/diagnostic/calibration?platform=${platform}&days=${days}`, session.accessToken);
  } catch (e) {
    if (e instanceof ApiUnavailableError) return <ApiUnavailable />;
    throw e;
  }
  const causes = (report?.causes ?? []).filter((c) => c.proposedFirst > 0 || c.confirmed > 0 || c.suggestions.length > 0);
  const quiet = (report?.causes.length ?? 0) - causes.length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm"><Link href="/editorial" className="link">{all.editorial.title}</Link></p>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.lead}</p>
      </div>

      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">
          <span className="block text-muted-foreground">{t.platform}</span>
          <select name="platform" defaultValue={platform} className="mt-1 rounded-md border bg-background px-3 py-2 text-sm">
            {PLATFORMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted-foreground">{t.period}</span>
          <select name="days" defaultValue={String(days)} className="mt-1 rounded-md border bg-background px-3 py-2 text-sm">
            {PERIODS.map((d) => <option key={d} value={d}>{t.days(d)}</option>)}
          </select>
        </label>
        <button type="submit" className="h-10 rounded-md border px-4 text-sm hover:bg-muted">{t.show}</button>
      </form>

      {report && (
        <Card>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
            <div><dt className="text-muted-foreground">{t.feedback}</dt><dd className="text-2xl font-semibold">{report.feedbackCount}</dd></div>
            <div><dt className="text-muted-foreground">{t.resolved}</dt><dd className="text-2xl font-semibold">{report.resolvedCount}</dd></div>
            <div><dt className="text-muted-foreground">{t.top1}</dt><dd className="text-2xl font-semibold">{pct(report.top1Rate, locale)}</dd></div>
            <div><dt className="text-muted-foreground">{t.top3}</dt><dd className="text-2xl font-semibold">{pct(report.top3Rate, locale)}</dd></div>
            <div><dt className="text-muted-foreground">{t.elsewhere}</dt><dd className="text-2xl font-semibold">{report.resolvedElsewhere}</dd></div>
          </dl>
          {report.resolvedElsewhere > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">{t.elsewhereHelp}</p>
          )}
        </Card>
      )}

      {causes.length === 0 ? (
        <Card>
          <CardDescription>{t.none}</CardDescription>
        </Card>
      ) : (
        <ul className="space-y-4">
          {causes.map((c) => (
            <li key={c.code}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{c.label}</CardTitle>
                    <p className="font-mono text-xs text-muted-foreground">{c.code} · {t.prior(num(c.prior))}</p>
                  </div>
                  <ReviseCause code={c.code} />
                </div>
                <p className="mt-2 text-sm">{t.stats(c.proposedFirst, c.confirmed, c.confirmedFirst, c.rejectedFirst)}</p>
                {c.suggestions.length > 0 ? (
                  <ul className="mt-3 list-disc space-y-1 pl-6 text-sm">
                    {c.suggestions.map((s) => <Suggestion key={`${s.kind}-${s.symptom?.code ?? ''}`} s={s} t={t} locale={locale} />)}
                  </ul>
                ) : (
                  c.confirmed < (report?.minSample ?? 5) && (
                    <p className="mt-2 text-xs text-muted-foreground">{t.notEnough(c.confirmed, report?.minSample ?? 5)}</p>
                  )
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {quiet > 0 && <p className="text-sm text-muted-foreground">{t.quiet(quiet)}</p>}
    </div>
  );
}
