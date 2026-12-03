'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AdminProductDto, AdminSellerDto, MarketplaceProductStatus, MarketplaceProgramDto, SalesReportRowDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';
import { itemHref, itemKindLabel } from '@/lib/labels';

const field = 'rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const productLabel: Record<MarketplaceProductStatus, string> = { pending: 'à valider', published: 'en vente', rejected: 'refusée', retired: 'retirée' };
const sellerLabel = { active: 'actif', suspended: 'suspendu', closed: 'fermé' } as const;
const euros = (cents: number) => (cents / 100).toFixed(2);

/** Validation des mises en vente, vendeurs et versements, déclaration annuelle des ventes. Chaque action est journalisée. */
export function AdminMarketplace({ products: p0, sellers: s0, program }: { products: AdminProductDto[]; sellers: AdminSellerDto[]; program: MarketplaceProgramDto }) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [products, setProducts] = useState(p0);
  const [sellers, setSellers] = useState(s0);
  const [shares, setShares] = useState<Record<string, string>>({});
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [report, setReport] = useState<SalesReportRowDto[] | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const refresh = async () => {
    const [p, s] = await Promise.all([
      apiRequest<AdminProductDto[]>('GET', '/admin/marketplace/products', token),
      apiRequest<AdminSellerDto[]>('GET', '/admin/marketplace/sellers', token),
    ]);
    setProducts(p);
    setSellers(s);
  };
  const run = (fn: () => Promise<string | void>) =>
    startTransition(async () => {
      setMessage(null);
      try {
        const text = await fn();
        if (text) setMessage({ text, error: false });
      } catch (e) {
        setMessage({ text: e instanceof Error ? e.message : 'Action impossible', error: true });
      }
    });

  const review = (p: AdminProductDto, decision: 'publish' | 'reject' | 'retire') =>
    run(async () => {
      let note: string | undefined;
      if (decision !== 'publish') {
        note = window.prompt(decision === 'reject' ? 'Motif du refus (montré au vendeur)' : 'Motif du retrait (montré au vendeur)') ?? '';
        if (note.trim().length < 3) return;
      }
      await apiRequest('POST', `/admin/marketplace/products/${p.id}/review`, token, { decision, note });
      await refresh();
      return { publish: `« ${p.title} » est en vente.`, reject: `« ${p.title} » est refusé.`, retire: `« ${p.title} » est retiré de la vente.` }[decision];
    });
  const gift = (p: AdminProductDto) =>
    run(async () => {
      const email = window.prompt(`Adresse e-mail du compte à qui offrir « ${p.title} »`);
      if (!email) return;
      await apiRequest('POST', `/admin/marketplace/products/${p.id}/gifts`, token, { email });
      return `Accès à « ${p.title} » offert.`;
    });
  const updateSeller = (s: AdminSellerDto, patch: { status?: 'active' | 'suspended'; sharePct?: number }) =>
    run(async () => {
      await apiRequest('PATCH', `/admin/marketplace/sellers/${s.userId}`, token, patch);
      await refresh();
      return patch.status ? `${s.name} : compte ${patch.status === 'active' ? 'réactivé' : 'suspendu'}.` : `${s.name} : part à ${patch.sharePct} %.`;
    });
  const pay = (s: AdminSellerDto) =>
    run(async () => {
      if (!window.confirm(`Verser ${formatPrice(s.availableCents)} à ${s.name} par virement Stripe ?`)) return;
      const { amountCents } = await apiRequest<{ amountCents: number }>('POST', `/admin/marketplace/sellers/${s.userId}/payouts`, token);
      await refresh();
      return `${formatPrice(amountCents)} versés à ${s.name}.`;
    });
  const loadReport = () => run(async () => setReport(await apiRequest<SalesReportRowDto[]>('GET', `/admin/marketplace/sales-report?year=${year}`, token)));
  const csv = (rows: SalesReportRowDto[]) => {
    const head = 'vendeur;email;ventes;T1 (EUR);T2 (EUR);T3 (EUR);T4 (EUR);commission plateforme (EUR);versé (EUR)';
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [cell(r.name), cell(r.email), r.sales, ...r.quarterCents.map(euros), euros(r.feesCents), euros(r.paidOutCents)].join(';'));
    return URL.createObjectURL(new Blob([`\uFEFF${[head, ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' }));
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Marketplace</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Part du vendeur par défaut {program.sellerSharePct} % du hors taxes, versable {program.holdDays} jours après la vente, versement à partir
          de {formatPrice(program.minPayoutCents)}. Vérifiez avant de publier que le cours ou le lab est de qualité et que le prix est raisonnable.
          Un remboursement fait dans Stripe ferme l’accès et annule la part non versée.
        </p>
        {!program.paymentEnabled && <p className="mt-2 text-sm font-medium">Le paiement en ligne est fermé (clés Stripe absentes) : aucune vente pour l’instant.</p>}
      </div>

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      <section aria-labelledby="mises-en-vente" className="space-y-3">
        <h2 id="mises-en-vente" className="text-xl font-semibold">Mises en vente ({products.length})</h2>
        {products.length === 0 && <CardDescription>Aucune mise en vente pour l’instant.</CardDescription>}
        {products.map((p) => (
          <Card key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 space-y-1">
              <CardTitle><Link href={itemHref(p)} className="hover:underline">{p.title}</Link>
                <span className="ml-2 text-sm font-normal text-muted-foreground">{itemKindLabel[p.kind]}</span></CardTitle>
              <p className="text-sm text-muted-foreground">
                {p.seller} ({p.sellerEmail}) · {formatPrice(p.priceCents, p.currency)} · {productLabel[p.status]} · {p.sales} vente{p.sales > 1 ? 's' : ''}
                {p.reviewNote && ` · motif : ${p.reviewNote}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.status === 'pending' && (
                <>
                  <Button onClick={() => review(p, 'publish')} disabled={pending} aria-label={`Publier ${p.title}`}>Publier</Button>
                  <Button variant="outline" onClick={() => review(p, 'reject')} disabled={pending} aria-label={`Refuser ${p.title}`}>Refuser</Button>
                </>
              )}
              {p.status === 'published' && (
                <Button variant="outline" onClick={() => review(p, 'retire')} disabled={pending} aria-label={`Retirer ${p.title} de la vente`}>Retirer</Button>
              )}
              {(p.status === 'published' || p.status === 'retired') && (
                <Button variant="outline" onClick={() => gift(p)} disabled={pending} aria-label={`Offrir l’accès à ${p.title}`}>Offrir l’accès</Button>
              )}
            </div>
          </Card>
        ))}
      </section>

      <section aria-labelledby="vendeurs" className="space-y-3">
        <h2 id="vendeurs" className="text-xl font-semibold">Vendeurs ({sellers.length})</h2>
        {sellers.length === 0 && <CardDescription>Aucun vendeur pour l’instant.</CardDescription>}
        {sellers.map((s) => (
          <Card key={s.userId} className="space-y-3">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 space-y-1">
                <CardTitle>{s.name}</CardTitle>
                <p className="text-sm text-muted-foreground">{s.email} · {sellerLabel[s.status]} · part {s.sharePct} %</p>
                <p className="text-sm">
                  {s.sales} vente{s.sales > 1 ? 's' : ''} · en attente {formatPrice(s.pendingCents)} · versable {formatPrice(s.availableCents)} · versé {formatPrice(s.paidCents)}
                  {s.payoutInProgress && ' · versement en cours'}
                  {!s.payoutsEnabled && ' · coordonnées de versement incomplètes'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {s.status !== 'closed' && (
                  <Button variant="outline" onClick={() => updateSeller(s, { status: s.status === 'active' ? 'suspended' : 'active' })} disabled={pending}>
                    {s.status === 'active' ? 'Suspendre' : 'Réactiver'}
                  </Button>
                )}
                <Button onClick={() => pay(s)} disabled={pending || !program.paymentEnabled || (!s.payoutInProgress && s.availableCents < program.minPayoutCents)}>
                  {s.payoutInProgress ? 'Reprendre le versement' : 'Verser'}
                </Button>
              </div>
            </div>
            {s.status !== 'closed' && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); updateSeller(s, { sharePct: Number(shares[s.userId]) }); }}>
                <label className="text-sm font-medium">
                  Part de {s.name} (%)
                  <input className={`${field} ml-2 w-20`} type="number" min={0} max={100} step={0.5} value={shares[s.userId] ?? String(s.sharePct)}
                    onChange={(e) => setShares({ ...shares, [s.userId]: e.target.value })} />
                </label>
                <Button type="submit" variant="outline" disabled={pending || (shares[s.userId] ?? String(s.sharePct)) === String(s.sharePct)}>Enregistrer</Button>
              </form>
            )}
          </Card>
        ))}
      </section>

      <section aria-labelledby="declaration" className="space-y-3">
        <h2 id="declaration" className="text-xl font-semibold">Déclaration annuelle des ventes (DAC7)</h2>
        <CardDescription>
          Ventes encaissées par vendeur et par trimestre (remboursements déduits), commission retenue et sommes versées, pour la déclaration
          à faire avant le 31 janvier de l’année suivante. L’identité complète de chaque vendeur (adresse, numéro fiscal) est dans son compte Stripe Connect.
        </CardDescription>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); loadReport(); }}>
          <label className="text-sm font-medium">
            Année
            <input className={`${field} ml-2 w-24`} type="number" min={2020} max={2100} value={year} onChange={(e) => setYear(e.target.value)} />
          </label>
          <Button type="submit" variant="outline" disabled={pending}>Afficher</Button>
          {report && report.length > 0 && (
            <a href={csv(report)} download={`ventes-marketplace-${year}.csv`} className="link text-sm">Télécharger (CSV)</a>
          )}
        </form>
        {report && (report.length === 0 ? <CardDescription>Aucune vente en {year}.</CardDescription> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Ventes {year} par vendeur</caption>
              <thead><tr><th scope="col" className="py-1">Vendeur</th><th scope="col">Ventes</th><th scope="col">T1</th><th scope="col">T2</th><th scope="col">T3</th><th scope="col">T4</th><th scope="col">Commission</th><th scope="col">Versé</th></tr></thead>
              <tbody>
                {report.map((r) => (
                  <tr key={r.sellerId} className="border-t">
                    <td className="py-1">{r.name}<br /><span className="text-xs text-muted-foreground">{r.email}</span></td>
                    <td>{r.sales}</td>
                    {r.quarterCents.map((q, i) => <td key={i}>{formatPrice(q)}</td>)}
                    <td>{formatPrice(r.feesCents)}</td><td>{formatPrice(r.paidOutCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </div>
  );
}
