'use client';

import { useEffect, useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { AffiliateCommissionStatus, AffiliateStatusDto, RedirectDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';

const commissionLabel: Record<AffiliateCommissionStatus, string> = {
  pending: 'En attente', available: 'Versable', paid: 'Versée', void: 'Annulée',
};
const payoutLabel = { pending: 'En cours', paid: 'Versé', failed: 'Échoué' } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');

/** Adhésion, lien d'invitation, soldes, commissions et coordonnées de versement (Stripe Connect). */
export function AffiliatePanel({ initial, returned }: { initial: AffiliateStatusDto; returned: 'retour' | 'relancer' | null }) {
  const { data: session } = useSession();
  const [status, setStatus] = useState(initial);
  const [accepted, setAccepted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { program, affiliate } = status;
  useEffect(() => setOrigin(window.location.origin), []);

  const run = (fn: () => Promise<void>) =>
    startTransition(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Action impossible');
      }
    });
  const join = () => run(async () => setStatus(await apiRequest<AffiliateStatusDto>('POST', '/me/affiliate', session?.accessToken, { acceptTerms: true })));
  const connect = () =>
    run(async () => {
      window.location.href = (await apiRequest<RedirectDto>('POST', '/me/affiliate/connect', session?.accessToken)).url;
    });
  const link = affiliate ? `${origin}/invitation/${affiliate.code}` : '';
  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    });

  const rules = (
    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
      <li>Vous touchez {program.commissionPct} % de chaque paiement d’abonnement de vos filleuls (hors taxes), pendant leurs {program.months} premiers mois.</li>
      <li>Est filleul la personne qui accepte votre invitation dans les {program.claimWindowDays} jours suivant la création de son compte, et qui ne s’est jamais abonnée.</li>
      <li>Une commission devient versable {program.holdDays} jours après le paiement (délai de remboursement). Une commission sur un paiement remboursé est annulée.</li>
      <li>Les versements se font par virement sur votre compte, à partir de {formatPrice(program.minPayoutCents)} de solde versable. Vos coordonnées sont saisies chez Stripe, jamais chez nous.</li>
      <li>Vos filleuls ne vous sont jamais nommés : vous voyez seulement leur nombre et vos commissions. Pas d’auto-parrainage, pas de faux comptes : le compte d’affiliation peut être suspendu.</li>
    </ul>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Affiliation</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Recommandez SysMaster : chaque abonnement de vos filleuls vous rapporte une commission.</p>
        {!program.paymentEnabled && (
          <p className="mt-2 text-sm font-medium">Le paiement en ligne n’est pas encore ouvert : vous pouvez adhérer et partager votre lien, les commissions commenceront avec les abonnements.</p>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {!affiliate ? (
        <Card>
          <CardTitle>Les règles du programme</CardTitle>
          {rules}
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); join(); }}>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
              <span>J’accepte ces conditions et le traitement de mes données d’affiliation (code, commissions, versements) décrit dans la politique de confidentialité.</span>
            </label>
            <Button type="submit" disabled={pending || !accepted}>Rejoindre le programme</Button>
          </form>
        </Card>
      ) : (
        <>
          {affiliate.status !== 'active' && (
            <p role="status" className="text-sm font-medium">
              {affiliate.status === 'suspended'
                ? 'Votre compte d’affiliation est suspendu : votre lien ne fonctionne plus et aucune commission ne s’ajoute. Contactez-nous pour en savoir plus.'
                : 'Votre compte d’affiliation est fermé.'}
            </p>
          )}
          <Card>
            <CardTitle>Votre lien d’invitation</CardTitle>
            <CardDescription>Code {affiliate.code} · commission de {affiliate.commissionPct} %</CardDescription>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="invitation-link">Lien d’invitation</label>
              <input id="invitation-link" readOnly value={link} className="min-w-0 flex-1 rounded-md border bg-card p-2 font-mono text-sm" onFocus={(e) => e.target.select()} />
              <Button variant="outline" onClick={copy} disabled={!link || affiliate.status !== 'active'}>Copier le lien</Button>
            </div>
            <p role="status" className="mt-2 text-sm">{copied ? 'Lien copié.' : ''}</p>
          </Card>

          <Card>
            <CardTitle>Vos résultats</CardTitle>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-muted-foreground">Filleuls</dt><dd className="text-lg font-semibold">{affiliate.referrals} (dont {affiliate.converted} abonnés)</dd></div>
              <div><dt className="text-muted-foreground">En attente</dt><dd className="text-lg font-semibold">{formatPrice(affiliate.pendingCents)}</dd></div>
              <div><dt className="text-muted-foreground">Versable</dt><dd className="text-lg font-semibold">{formatPrice(affiliate.availableCents)}</dd></div>
              <div><dt className="text-muted-foreground">Déjà versé</dt><dd className="text-lg font-semibold">{formatPrice(affiliate.paidCents)}</dd></div>
            </dl>
          </Card>

          <Card>
            <CardTitle>Coordonnées de versement</CardTitle>
            <CardDescription>
              {affiliate.payoutsEnabled
                ? 'Votre compte de versement est prêt. Les virements arrivent sur le compte bancaire indiqué chez Stripe.'
                : affiliate.connected
                  ? 'Votre compte de versement n’est pas encore complet : Stripe attend encore des informations.'
                  : 'Pour recevoir vos commissions, indiquez vos coordonnées bancaires et votre identité chez Stripe, notre prestataire de paiement.'}
            </CardDescription>
            {returned === 'relancer' && <p role="status" className="mt-2 text-sm">Le formulaire Stripe a expiré : reprenez-le.</p>}
            {returned === 'retour' && !affiliate.payoutsEnabled && <p role="status" className="mt-2 text-sm">Merci. Stripe vérifie vos informations, cela peut prendre quelques minutes.</p>}
            <Button className="mt-3" variant="outline" onClick={connect} disabled={pending || !program.paymentEnabled || affiliate.status !== 'active'}>
              {affiliate.payoutsEnabled ? 'Ouvrir mon espace Stripe' : affiliate.connected ? 'Compléter chez Stripe' : 'Renseigner mes coordonnées'}
            </Button>
          </Card>

          <section aria-labelledby="commissions" className="space-y-2">
            <h2 id="commissions" className="text-xl font-semibold">Commissions</h2>
            {affiliate.commissions.length === 0 ? (
              <CardDescription>Aucune commission pour l’instant.</CardDescription>
            ) : (
              <table className="w-full text-left text-sm">
                <thead><tr><th scope="col" className="py-1">Date</th><th scope="col">Montant</th><th scope="col">État</th><th scope="col">Versable le</th></tr></thead>
                <tbody>
                  {affiliate.commissions.map((c, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1">{day(c.createdAt)}</td><td>{formatPrice(c.amountCents, c.currency)}</td>
                      <td>{commissionLabel[c.status]}</td><td>{c.status === 'pending' ? day(c.availableAt) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {affiliate.payouts.length > 0 && (
            <section aria-labelledby="payouts" className="space-y-2">
              <h2 id="payouts" className="text-xl font-semibold">Versements</h2>
              <ul className="space-y-1 text-sm">
                {affiliate.payouts.map((p, i) => (
                  <li key={i}>{day(p.createdAt)} · {formatPrice(p.amountCents, p.currency)} · {payoutLabel[p.status]}</li>
                ))}
              </ul>
            </section>
          )}

          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Rappel des règles</summary>
            {rules}
          </details>
        </>
      )}
    </div>
  );
}
