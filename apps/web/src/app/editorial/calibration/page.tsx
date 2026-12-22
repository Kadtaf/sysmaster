import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import type { CalibrationReportDto, CalibrationSuggestionDto } from '@sysmaster/contracts';
import { ApiUnavailable } from '@/components/api-unavailable';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiUnavailableError, apiGet } from '@/lib/api';
import { authOptions } from '@/lib/auth';
import { ReviseCause } from './revise-cause';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Calibration du diagnostic' };

const PLATFORMS = [
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'docker', label: 'Docker' },
] as const;
const PERIODS = [30, 90, 180, 365] as const;
const REVIEW_ROLES = ['reviewer', 'admin', 'super_admin'];

const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)} %`);
const num = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

function Suggestion({ s }: { s: CalibrationSuggestionDto }) {
  const what =
    s.kind === 'prior'
      ? `A priori : ${num(s.current ?? 0)} → ${num(s.suggested)}`
      : s.kind === 'likelihood'
        ? `Règle « ${s.symptom?.label} » : ${num(s.current ?? 0)} → ${num(s.suggested)}`
        : `Nouvelle règle « ${s.symptom?.label} » : ${num(s.suggested)}`;
  return (
    <li>
      <span className="font-medium">{what}</span>
      <span className="text-muted-foreground"> — {s.reason} (échantillon : {s.sample})</span>
    </li>
  );
}

export default async function CalibrationPage({ searchParams }: { searchParams: Promise<{ platform?: string; days?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) redirect('/connexion?callbackUrl=/editorial/calibration');
  const roles = session.user?.roles ?? [];
  if (!roles.some((r) => REVIEW_ROLES.includes(r))) {
    return (
      <Card>
        <CardTitle>Calibration du diagnostic</CardTitle>
        <CardDescription>Réservé aux relecteurs et administrateurs.</CardDescription>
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
        <p className="text-sm"><Link href="/editorial" className="link">Rédaction</Link></p>
        <h1 className="text-3xl font-bold">Calibration du diagnostic</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Ce que disent les retours « cette piste a-t-elle résolu ? », cause par cause. Les chiffres proposés ne s’appliquent
          jamais seuls : pour en retenir un, ouvrez une révision de la cause, qui sera relue et rejouée sur les cas de
          référence avant publication. Les retours viennent surtout de personnes dont le problème est réglé : lisez-les comme
          des indices.
        </p>
      </div>

      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">
          <span className="block text-muted-foreground">Plateforme</span>
          <select name="platform" defaultValue={platform} className="mt-1 rounded-md border bg-background px-3 py-2 text-sm">
            {PLATFORMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted-foreground">Période</span>
          <select name="days" defaultValue={String(days)} className="mt-1 rounded-md border bg-background px-3 py-2 text-sm">
            {PERIODS.map((d) => <option key={d} value={d}>{d} derniers jours</option>)}
          </select>
        </label>
        <button type="submit" className="h-10 rounded-md border px-4 text-sm hover:bg-muted">Afficher</button>
      </form>

      {report && (
        <Card>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
            <div><dt className="text-muted-foreground">Retours</dt><dd className="text-2xl font-semibold">{report.feedbackCount}</dd></div>
            <div><dt className="text-muted-foreground">Résolus</dt><dd className="text-2xl font-semibold">{report.resolvedCount}</dd></div>
            <div><dt className="text-muted-foreground">Bonne piste en tête</dt><dd className="text-2xl font-semibold">{pct(report.top1Rate)}</dd></div>
            <div><dt className="text-muted-foreground">Dans les trois premières</dt><dd className="text-2xl font-semibold">{pct(report.top3Rate)}</dd></div>
            <div><dt className="text-muted-foreground">Résolus par une autre cause</dt><dd className="text-2xl font-semibold">{report.resolvedElsewhere}</dd></div>
          </dl>
          {report.resolvedElsewhere > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Un problème résolu par une cause qu’aucune piste ne proposait signale une connaissance manquante : une cause à créer
              ou des symptômes à relier.
            </p>
          )}
        </Card>
      )}

      {causes.length === 0 ? (
        <Card>
          <CardDescription>Aucun retour sur cette période pour cette plateforme.</CardDescription>
        </Card>
      ) : (
        <ul className="space-y-4">
          {causes.map((c) => (
            <li key={c.code}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{c.label}</CardTitle>
                    <p className="font-mono text-xs text-muted-foreground">{c.code} · a priori {num(c.prior)}</p>
                  </div>
                  <ReviseCause code={c.code} />
                </div>
                <p className="mt-2 text-sm">
                  Proposée en tête {c.proposedFirst} fois · a résolu {c.confirmed} fois (dont {c.confirmedFirst} en tête) · en tête sans
                  résoudre {c.rejectedFirst} fois
                </p>
                {c.suggestions.length > 0 ? (
                  <ul className="mt-3 list-disc space-y-1 pl-6 text-sm">
                    {c.suggestions.map((s) => <Suggestion key={`${s.kind}-${s.symptom?.code ?? ''}`} s={s} />)}
                  </ul>
                ) : (
                  c.confirmed < (report?.minSample ?? 5) && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Pas encore assez de résolutions confirmées ({c.confirmed} sur {report?.minSample}) pour juger ses règles.
                    </p>
                  )
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {quiet > 0 && <p className="text-sm text-muted-foreground">{quiet} autre(s) cause(s) sans retour sur la période.</p>}
    </div>
  );
}
