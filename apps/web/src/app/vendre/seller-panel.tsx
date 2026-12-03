'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import type { MarketplaceProductStatus, RedirectDto, SellerCourseDto, SellerEarningStatus, SellerStatusDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/billing';
import { apiRequest } from '@/lib/client-api';
import { itemHref, itemKindLabel } from '@/lib/labels';

const productLabel: Record<MarketplaceProductStatus, string> = {
  pending: 'En attente de validation', published: 'En vente', rejected: 'Refusé', retired: 'Retiré de la vente',
};
const earningLabel: Record<SellerEarningStatus, string> = { pending: 'En attente', available: 'Versable', paid: 'Versé', void: 'Annulé' };
const payoutLabel = { pending: 'En cours', paid: 'Versé', failed: 'Échoué' } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
const field = 'w-28 rounded-md border bg-card p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

/** Espace vendeur : conditions, mise en vente des cours, labs et exercices écrits, ventes, gains et coordonnées de versement. */
export function SellerPanel({ initial, author, returned }: { initial: SellerStatusDto; author: boolean; returned: 'retour' | 'relancer' | null }) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [status, setStatus] = useState(initial);
  const [accepted, setAccepted] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const { program, seller } = status;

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
  const join = () => run(async () => setStatus(await apiRequest<SellerStatusDto>('POST', '/me/seller', token, { acceptTerms: true })));
  const priceOf = (c: SellerCourseDto) => prices[c.id] ?? (c.product ? (c.product.priceCents / 100).toString().replace('.', ',') : '');
  const save = (c: SellerCourseDto) =>
    run(async () => {
      const priceCents = Math.round(Number(priceOf(c).replace(',', '.')) * 100);
      setStatus(await apiRequest<SellerStatusDto>('POST', '/me/seller/listings', token, { [{ course: 'courseId', lab: 'labId', quiz: 'quizId' }[c.kind]]: c.id, priceCents }));
      return c.product?.status === 'published' ? `Nouveau prix de « ${c.title} » enregistré.` : `« ${c.title} » est envoyé en validation.`;
    });
  const retire = (c: SellerCourseDto) =>
    run(async () => {
      if (!window.confirm(`Retirer « ${c.title} » de la vente ? Les acheteurs gardent leur accès.`)) return;
      setStatus(await apiRequest<SellerStatusDto>('POST', `/me/seller/listings/${c.product!.id}/retire`, token));
      return `« ${c.title} » est retiré de la vente.`;
    });
  const connect = () =>
    run(async () => {
      window.location.href = (await apiRequest<RedirectDto>('POST', '/me/seller/connect', token)).url;
    });

  const rules = (
    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
      <li>Vous vendez les cours, les labs et les quiz (packs d’exercices) que vous avez écrits et fait relire dans l’espace éditorial, hors des parcours officiels, des labs exigés par une certification et des quiz reliés à une fiche de commande. Chaque mise en vente est validée par l’équipe.</li>
      <li>Vous fixez le prix TTC, de {formatPrice(program.minPriceCents)} à {formatPrice(program.maxPriceCents)}. La première leçon d’un cours, l’énoncé d’un lab et la première question d’un pack restent en accès libre. Les questions d’un pack en vente ne servent plus aux examens.</li>
      <li>Vous touchez {program.sellerSharePct} % du montant hors taxes de chaque vente ; le reste couvre la plateforme et les frais de paiement.</li>
      <li>Un gain devient versable {program.holdDays} jours après la vente ; une vente remboursée annule le gain qui n’a pas encore été versé.</li>
      <li>Les versements se font par virement sur votre compte, à partir de {formatPrice(program.minPayoutCents)} de solde versable. Votre identité et votre compte bancaire sont saisis chez Stripe, jamais chez nous.</li>
      <li>La loi impose à la plateforme de déclarer chaque année aux impôts les ventes de ses vendeurs (directive européenne DAC7) ; ces revenus sont aussi à déclarer par vous.</li>
      <li>Une fois votre contenu en vente, vous seul (et l’équipe) pouvez le modifier. Les acheteurs gardent l’accès même si vous le retirez de la vente.</li>
      <li>Vos acheteurs ne vous sont jamais nommés.</li>
    </ul>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Vendre mes contenus</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Proposez vos cours, labs et packs d’exercices sur la <Link href="/marketplace" className="link">marketplace</Link> et touchez une part de chaque vente.
        </p>
        {!program.paymentEnabled && (
          <p className="mt-2 text-sm font-medium">Le paiement en ligne n’est pas encore ouvert : vous pouvez préparer vos mises en vente, les ventes commenceront à l’ouverture.</p>
        )}
      </div>

      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{message.text}</p>}

      {!seller ? (
        <Card>
          <CardTitle>Les conditions de vente</CardTitle>
          {rules}
          {author ? (
            <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); join(); }}>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
                <span>J’accepte ces conditions de vente et le traitement de mes données de vendeur (contenus vendus, ventes, versements) décrit dans la politique de confidentialité.</span>
              </label>
              <Button type="submit" disabled={pending || !accepted}>Devenir vendeur</Button>
            </form>
          ) : (
            <p className="mt-4 text-sm">La vente est réservée aux auteurs. Pour écrire des cours, des labs ou des quiz, demandez le rôle d’auteur à l’équipe.</p>
          )}
        </Card>
      ) : (
        <>
          {seller.status !== 'active' && (
            <p role="status" className="text-sm font-medium">
              {seller.status === 'suspended'
                ? 'Votre compte vendeur est suspendu : vos contenus ne sont plus proposés à la vente. Contactez-nous pour en savoir plus.'
                : 'Votre compte vendeur est fermé.'}
            </p>
          )}

          <Card>
            <CardTitle>Vos résultats</CardTitle>
            <CardDescription>Votre part : {seller.sharePct} % du montant hors taxes de chaque vente.</CardDescription>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-muted-foreground">Ventes</dt><dd className="text-lg font-semibold">{seller.sales}</dd></div>
              <div><dt className="text-muted-foreground">En attente</dt><dd className="text-lg font-semibold">{formatPrice(seller.pendingCents)}</dd></div>
              <div><dt className="text-muted-foreground">Versable</dt><dd className="text-lg font-semibold">{formatPrice(seller.availableCents)}</dd></div>
              <div><dt className="text-muted-foreground">Déjà versé</dt><dd className="text-lg font-semibold">{formatPrice(seller.paidCents)}</dd></div>
            </dl>
          </Card>

          <section aria-labelledby="mes-cours" className="space-y-3">
            <h2 id="mes-cours" className="text-xl font-semibold">Mes contenus</h2>
            {seller.items.length === 0 && (
              <CardDescription>
                Rien à vendre pour l’instant : écrivez un cours, un lab ou un quiz dans l’<Link href="/editorial" className="link">espace éditorial</Link> et
                faites-le relire ; une fois publié, il apparaît ici. Un lab exigé par une certification et un quiz relié à une fiche restent ouverts à tous.
              </CardDescription>
            )}
            {seller.items.map((c) => (
              <Card key={c.id} className="space-y-3">
                <div>
                  <CardTitle>
                    <Link href={itemHref(c)} className="hover:underline">{c.title}</Link>
                    <span className="ml-2 text-sm font-normal text-muted-foreground">{itemKindLabel[c.kind]}</span>
                  </CardTitle>
                  <CardDescription>
                    {c.product ? `${productLabel[c.product.status]} · ${formatPrice(c.product.priceCents, c.product.currency)} · ${c.product.sales} vente${c.product.sales > 1 ? 's' : ''}` : 'Pas en vente'}
                    {c.product?.reviewNote && ` · motif : ${c.product.reviewNote}`}
                  </CardDescription>
                </div>
                {seller.status === 'active' && (
                  <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save(c); }}>
                    <label className="text-sm font-medium">
                      Prix TTC de « {c.title} » (€)
                      <input className={`${field} ml-2`} inputMode="decimal" value={priceOf(c)} required pattern="[0-9]+([,.][0-9]{1,2})?"
                        onChange={(e) => setPrices({ ...prices, [c.id]: e.target.value })} />
                    </label>
                    <Button type="submit" disabled={pending || !priceOf(c)}>
                      {!c.product || c.product.status === 'rejected' || c.product.status === 'retired' ? 'Mettre en vente' : 'Changer le prix'}
                    </Button>
                    {(c.product?.status === 'pending' || c.product?.status === 'published') && (
                      <Button type="button" variant="outline" onClick={() => retire(c)} disabled={pending}>Retirer de la vente</Button>
                    )}
                  </form>
                )}
              </Card>
            ))}
          </section>

          <Card>
            <CardTitle>Coordonnées de versement</CardTitle>
            <CardDescription>
              {seller.payoutsEnabled
                ? 'Votre compte de versement est prêt. Les virements arrivent sur le compte bancaire indiqué chez Stripe.'
                : seller.connected
                  ? 'Votre compte de versement n’est pas encore complet : Stripe attend encore des informations.'
                  : 'Pour recevoir vos gains, indiquez votre identité et vos coordonnées bancaires chez Stripe, notre prestataire de paiement. Le même compte sert aussi à l’affiliation.'}
            </CardDescription>
            {returned === 'relancer' && <p role="status" className="mt-2 text-sm">Le formulaire Stripe a expiré : reprenez-le.</p>}
            {returned === 'retour' && !seller.payoutsEnabled && <p role="status" className="mt-2 text-sm">Merci. Stripe vérifie vos informations, cela peut prendre quelques minutes.</p>}
            <Button className="mt-3" variant="outline" onClick={connect} disabled={pending || !program.paymentEnabled || seller.status !== 'active'}>
              {seller.payoutsEnabled ? 'Ouvrir mon espace Stripe' : seller.connected ? 'Compléter chez Stripe' : 'Renseigner mes coordonnées'}
            </Button>
          </Card>

          <section aria-labelledby="ventes" className="space-y-2">
            <h2 id="ventes" className="text-xl font-semibold">Ventes</h2>
            {seller.recentSales.length === 0 ? (
              <CardDescription>Aucune vente pour l’instant.</CardDescription>
            ) : (
              <table className="w-full text-left text-sm">
                <thead><tr><th scope="col" className="py-1">Date</th><th scope="col">Cours ou lab</th><th scope="col">Prix payé</th><th scope="col">Votre part</th><th scope="col">État</th></tr></thead>
                <tbody>
                  {seller.recentSales.map((s, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1">{day(s.date)}</td><td>{s.title}</td><td>{formatPrice(s.amountCents, s.currency)}</td>
                      <td>{formatPrice(s.sellerCents, s.currency)}</td>
                      <td>{s.refunded ? 'Remboursée' : earningLabel[s.status]}{s.status === 'pending' && s.availableAt && ` (versable le ${day(s.availableAt)})`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {seller.payouts.length > 0 && (
            <section aria-labelledby="versements" className="space-y-2">
              <h2 id="versements" className="text-xl font-semibold">Versements</h2>
              <ul className="space-y-1 text-sm">
                {seller.payouts.map((p, i) => <li key={i}>{day(p.createdAt)} · {formatPrice(p.amountCents, p.currency)} · {payoutLabel[p.status]}</li>)}
              </ul>
            </section>
          )}

          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Rappel des conditions de vente</summary>
            {rules}
          </details>
        </>
      )}
    </div>
  );
}
