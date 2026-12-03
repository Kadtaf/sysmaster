import type {
  AdminProductDto, MarketplaceItemDto, SalesReportRowDto, SellerCourseDto, SellerSaleDto,
} from '@sysmaster/contracts';
import type { ItemKind, ProductStatus, SellerStatus } from '../domain/marketplace';

export interface SellerRow {
  userId: string;
  status: SellerStatus;
  sharePct: number;
  createdAt: Date;
}

export interface SellerTotals {
  sales: number;
  pendingCents: number;
  availableCents: number;
  paidCents: number;
  payoutInProgress: boolean;
}

export interface AdminSellerRow extends SellerRow, SellerTotals {
  name: string;
  email: string;
  payoutsEnabled: boolean;
}

export interface ProductRow {
  id: string;
  sellerId: string;
  kind: ItemKind;
  /** Identifiant du cours ou du lab. */
  targetId: string;
  slug: string;
  title: string;
  priceCents: number;
  currency: string;
  status: ProductStatus;
  sellerStatus: SellerStatus;
}

/** Versement réservé : montant figé et ventes concernées, en attendant le virement Stripe. */
export interface StartedSellerPayout {
  payoutId: string;
  amountCents: number;
  currency: string;
}

export abstract class MarketplaceRepository {
  abstract seller(userId: string): Promise<SellerRow | null>;
  abstract joinSeller(userId: string, sharePct: number): Promise<void>;
  /** Cours, labs et quiz publiés dont la personne a écrit la première version, avec leur mise en vente. */
  abstract authoredItems(userId: string): Promise<SellerCourseDto[]>;
  abstract ownsSellable(userId: string, kind: ItemKind, targetId: string): Promise<boolean>;
  /** Quiz relié à une fiche de commande (il reste ouvert à tous). */
  abstract linkedToCommand(quizId: string): Promise<boolean>;
  /** Lab exigé par une certification (il reste ouvert à tous). */
  abstract requiredByCertification(labId: string): Promise<boolean>;
  abstract product(id: string): Promise<ProductRow | null>;
  abstract productOf(kind: ItemKind, targetId: string): Promise<ProductRow | null>;
  /**
   * Met en vente (à valider) ou change le prix. Une mise en vente refusée ou retirée repart en validation ;
   * une mise en vente publiée garde son statut, nouveau prix compris. Journalisé.
   */
  abstract saveListing(sellerId: string, kind: ItemKind, targetId: string, priceCents: number): Promise<void>;
  /** Le vendeur retire son cours ou son lab de la vente (les acheteurs gardent l'accès). Journalisé. Faux si rien à retirer. */
  abstract retire(productId: string, sellerId: string): Promise<boolean>;
  abstract totals(sellerId: string, now: Date): Promise<SellerTotals>;
  abstract sales(sellerId: string, now: Date, limit: number): Promise<SellerSaleDto[]>;
  abstract payouts(sellerId: string, limit: number): Promise<{ createdAt: string; amountCents: number; currency: string; status: 'pending' | 'paid' | 'failed' }[]>;
  abstract catalog(): Promise<MarketplaceItemDto[]>;
  abstract hasAccess(productId: string, userId: string): Promise<boolean>;
  abstract createOrder(o: { productId: string; buyerId: string; sellerId: string; amountCents: number; currency: string }): Promise<string>;
  abstract attachCheckout(orderId: string, sessionId: string): Promise<void>;

  // Administration (chaque écriture est journalisée)
  abstract adminProducts(): Promise<AdminProductDto[]>;
  /**
   * publish : une mise en vente en attente ouvre la vente ; les personnes qui avaient déjà commencé le
   * cours (ou ouvert le lab) gardent l'accès. reject : refusée avec un motif. retire : retirée de la vente. Faux si l'état ne s'y prête pas.
   */
  abstract review(productId: string, decision: 'publish' | 'reject' | 'retire', note: string | null, adminId: string): Promise<boolean>;
  abstract sellers(now: Date): Promise<AdminSellerRow[]>;
  abstract updateSeller(userId: string, patch: { status?: 'active' | 'suspended'; sharePct?: number }, adminId: string): Promise<boolean>;
  /** Offre l'accès à un compte (par son e-mail). Null si le compte est inconnu ; faux s'il avait déjà accès. */
  abstract gift(productId: string, email: string, adminId: string): Promise<boolean | null>;
  /** Réserve un versement (un seul en cours par vendeur) ; reprend celui resté en cours. Null si rien n'est versable. */
  abstract startPayout(sellerId: string, now: Date, adminId: string): Promise<StartedSellerPayout | null>;
  abstract completePayout(payoutId: string, transferId: string): Promise<void>;
  abstract failPayout(payoutId: string, failure: string): Promise<void>;
  abstract salesReport(year: number): Promise<SalesReportRowDto[]>;
}
