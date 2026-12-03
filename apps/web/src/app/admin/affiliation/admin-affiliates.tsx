'use client';

import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AdminAffiliateCommissionDto, AdminAffiliateDto, AffiliateCommissionStatus, AffiliateProgramDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';

const field = 'rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const statusLabel = { active: 'actif', suspended: 'suspendu', closed: 'fermé' } as const;
const commissionLabel: Record<AffiliateCommissionStatus, string> = { pending: 'en attente', available: 'versable', paid: 'versée', void: 'annulée' };
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');

/** Suivi des affiliés : suspension, taux, annulation d'une commission, versement. Chaque action est journalisée. */
export function AdminAffiliates({ affiliates: initial, program }: { affiliates: AdminAffiliateDto[]; program: AffiliateProgramDto }) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [affiliates, setAffiliates] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [commissions, setCommissions] = useState<AdminAffiliateCommissionDto[]>([]);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const refresh = async () => setAffiliates(await apiRequest<AdminAffiliateDto[]>('GET', '/admin/affiliates', token));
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

  const show = (a: AdminAffiliateDto) =>
    run(async () => {
      if (open === a.id) return setOpen(null);
      setCommissions(await apiRequest<AdminAffiliateCommissionDto[]>('GET', `/admin/affiliates/${a.id}/commissions`, token));
      setOpen(a.id);
    });
  const update = (a: AdminAffiliateDto, patch: { status?: 'active' | 'suspended'; commissionPct?: number }) =>
    run(async () => {
      await apiRequest('PATCH', `/admin/affiliates/${a.id}`, token, patch);
      await refresh();
      return patch.status ? `${a.name} : compte ${patch.status === 'active' ? 'réactivé' : 'suspendu'}.` : `${a.name} : commission à ${patch.commissionPct} %.`;
    });
  const pay = (a: AdminAffiliateDto) =>
    run(async () => {
      if (!window.confirm(`Verser ${formatPrice(a.availableCents)} à ${a.name} par virement Stripe ?`)) return;
      const { amountCents } = await apiRequest<{ amountCents: number }>('POST', `/admin/affiliates/${a.id}/payouts`, token);
      await refresh();
      return `${formatPrice(amountCents)} versés à ${a.name}.`;
    });
  const voidOne = (a: AdminAffiliateDto, c: AdminAffiliateCommissionDto) =>
    run(async () => {
      const reason = window.prompt('Motif de l’annulation (remboursement, fraude…)');
      if (!reason || reason.trim().length < 3) return;
      await apiRequest('POST', `/admin/affiliate-commissions/${c.id}/void`, token, { reason });
      setCommissions(await apiRequest<AdminAffiliateCommissionDto[]>('GET', `/admin/affiliates/${a.id}/commissions`, token));
      await refresh();
      return 'Commission annulée.';
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Affiliation</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Commission par défaut {program.commissionPct} % pendant {program.months} mois, versable {program.holdDays} jours après le paiement,
          versement à partir de {formatPrice(program.minPayoutCents)}. Les réglages se changent par variables d’environnement (README, « Réglages à fournir »).
          Pensez à annuler la commission d’un paiement remboursé avant qu’elle soit versée.
        </p>
        {!program.paymentEnabled && (
          <p className="mt-2 text-sm font-medium">Le paiement en ligne est fermé (clés Stripe absentes) : aucune commission ni aucun versement pour l’instant.</p>
        )}
      </div>

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      <section aria-labelledby="affiliates-list" className="space-y-3">
        <h2 id="affiliates-list" className="text-xl font-semibold">Affiliés ({affiliates.length})</h2>
        {affiliates.length === 0 && <CardDescription>Aucun affilié pour l’instant.</CardDescription>}
        {affiliates.map((a) => (
          <Card key={a.id} className="space-y-3">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 space-y-1">
                <CardTitle>{a.name} <span className="font-mono text-sm font-normal">{a.code}</span></CardTitle>
                <p className="text-sm text-muted-foreground">
                  {a.email} · {statusLabel[a.status]} · {a.commissionPct} % · depuis le {day(a.joinedAt)}
                </p>
                <p className="text-sm">
                  {a.referrals} filleul{a.referrals > 1 ? 's' : ''} ({a.converted} abonné{a.converted > 1 ? 's' : ''}) · en attente {formatPrice(a.pendingCents)} ·
                  versable {formatPrice(a.availableCents)} · versé {formatPrice(a.paidCents)}
                  {a.payoutInProgress && ' · versement en cours'}
                  {!a.payoutsEnabled && ' · coordonnées de versement incomplètes'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => show(a)} disabled={pending} aria-expanded={open === a.id}>
                  {open === a.id ? 'Masquer' : 'Commissions'}
                </Button>
                {a.status !== 'closed' && (
                  <Button variant="outline" onClick={() => update(a, { status: a.status === 'active' ? 'suspended' : 'active' })} disabled={pending}>
                    {a.status === 'active' ? 'Suspendre' : 'Réactiver'}
                  </Button>
                )}
                <Button onClick={() => pay(a)} disabled={pending || !program.paymentEnabled || (!a.payoutInProgress && a.availableCents < program.minPayoutCents)}>
                  {a.payoutInProgress ? 'Reprendre le versement' : 'Verser'}
                </Button>
              </div>
            </div>
            {a.status !== 'closed' && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); update(a, { commissionPct: Number(rates[a.id]) }); }}>
                <label className="text-sm font-medium">
                  Commission de {a.name} (%)
                  <input className={`${field} ml-2 w-20`} type="number" min={0} max={50} step={0.5} value={rates[a.id] ?? String(a.commissionPct)}
                    onChange={(e) => setRates({ ...rates, [a.id]: e.target.value })} />
                </label>
                <Button type="submit" variant="outline" disabled={pending || (rates[a.id] ?? String(a.commissionPct)) === String(a.commissionPct)}>Enregistrer</Button>
              </form>
            )}
            {open === a.id && (
              commissions.length === 0 ? <CardDescription>Aucune commission.</CardDescription> : (
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Commissions de {a.name}</caption>
                  <thead><tr><th scope="col" className="py-1">Date</th><th scope="col">Paiement</th><th scope="col">Commission</th><th scope="col">État</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {commissions.map((c) => (
                      <tr key={c.id} className="border-t">
                        <td className="py-1">{day(c.createdAt)}</td>
                        <td>{formatPrice(c.baseCents, c.currency)}</td>
                        <td>{formatPrice(c.amountCents, c.currency)}</td>
                        <td>{commissionLabel[c.status]}{c.status === 'pending' && ` (versable le ${day(c.availableAt)})`}{c.voidReason && ` : ${c.voidReason}`}</td>
                        <td>
                          {(c.status === 'pending' || c.status === 'available') && (
                            <Button variant="outline" onClick={() => voidOne(a, c)} disabled={pending} aria-label={`Annuler la commission du ${day(c.createdAt)}`}>Annuler</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}
