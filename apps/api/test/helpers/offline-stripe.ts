import Stripe from 'stripe';
import { StripeGateway } from '../../src/modules/billing/infrastructure/stripe.gateway';

export const WHSEC = 'whsec_e2e_secret';
const signer = new Stripe('sk_test_x').webhooks;

/** Vraie vérification de signature et vraie traduction ; seuls les appels sortants vers Stripe sont simulés. */
export class OfflineStripe extends StripeGateway {
  readonly calls: { method: string; args: unknown }[] = [];
  /** Simule une panne de Stripe à la résiliation et au remboursement. */
  failing = false;
  private n = 0;
  constructor() {
    super({ secretKey: 'sk_test_offline', webhookSecret: WHSEC, prices: 'premium:price_premium,pro:price_pro' });
  }
  override async createCustomer(userId: string) {
    this.calls.push({ method: 'createCustomer', args: userId });
    return `cus_e2e_${Date.now()}_${++this.n}`;
  }
  override async createCheckout(o: Parameters<StripeGateway['createCheckout']>[0]) {
    this.calls.push({ method: 'createCheckout', args: o });
    return 'https://checkout.stripe.test/c/pay/cs_test_1';
  }
  override async createExamCheckout(o: Parameters<StripeGateway['createExamCheckout']>[0]) {
    this.calls.push({ method: 'createExamCheckout', args: o });
    return { url: `https://checkout.stripe.test/c/pay/cs_exam_${o.purchaseId}`, sessionId: `cs_exam_${o.purchaseId}` };
  }
  override async createSeatCheckout(o: Parameters<StripeGateway['createSeatCheckout']>[0]) {
    this.calls.push({ method: 'createSeatCheckout', args: o });
    return { url: `https://checkout.stripe.test/c/pay/cs_seats_${o.purchaseId}`, sessionId: `cs_seats_${o.purchaseId}` };
  }
  override async createCourseCheckout(o: Parameters<StripeGateway['createCourseCheckout']>[0]) {
    this.calls.push({ method: 'createCourseCheckout', args: o });
    return { url: `https://checkout.stripe.test/c/pay/cs_course_${o.orderId}`, sessionId: `cs_course_${o.orderId}` };
  }
  override async cancelSubscriptionNow(subscriptionId: string) {
    this.calls.push({ method: 'cancelSubscriptionNow', args: subscriptionId });
    if (this.failing) throw new Error('Stripe injoignable (simulé)');
  }
  override async refundPayment(paymentIntentId: string) {
    this.calls.push({ method: 'refundPayment', args: paymentIntentId });
    if (this.failing) throw new Error('Stripe injoignable (simulé)');
  }
  override async ensureCoupon(o: Parameters<StripeGateway['ensureCoupon']>[0]) {
    this.calls.push({ method: 'ensureCoupon', args: o });
  }
  /** État du compte de versement simulé ; `transferError` simule un refus ou une panne au virement. */
  payoutsEnabled = true;
  transferError: Error | null = null;
  override async createConnectAccount(userId: string) {
    this.calls.push({ method: 'createConnectAccount', args: userId });
    return `acct_e2e_${userId.slice(0, 8)}`;
  }
  override async connectOnboardingLink(accountId: string, refreshUrl: string, returnUrl: string) {
    this.calls.push({ method: 'connectOnboardingLink', args: { accountId, refreshUrl, returnUrl } });
    return `https://connect.stripe.test/setup/${accountId}`;
  }
  override async connectDashboardLink(accountId: string) {
    this.calls.push({ method: 'connectDashboardLink', args: accountId });
    return `https://connect.stripe.test/express/${accountId}`;
  }
  override async connectPayoutsEnabled(accountId: string) {
    this.calls.push({ method: 'connectPayoutsEnabled', args: accountId });
    return this.payoutsEnabled;
  }
  override async transfer(o: Parameters<StripeGateway['transfer']>[0]) {
    this.calls.push({ method: 'transfer', args: o });
    if (this.transferError) throw this.transferError;
    return `tr_e2e_${o.payoutId.slice(0, 8)}`;
  }
  override async createPortal(customerId: string, returnUrl: string) {
    this.calls.push({ method: 'createPortal', args: { customerId, returnUrl } });
    return 'https://billing.stripe.test/p/session_1';
  }
}

let seq = 0;
export const stripeEvent = (type: string, object: Record<string, unknown>, created = Math.floor(Date.now() / 1000)) => ({
  id: `evt_e2e_${Date.now()}_${++seq}`, object: 'event', type, created, data: { object },
});

export function signedWebhook(event: object, secret = WHSEC) {
  const payload = JSON.stringify(event);
  return { payload, signature: signer.generateTestHeaderString({ payload, secret }) };
}

export const subscriptionObject = (o: { id: string; customer: string; price?: string; status?: string; userId?: string; cancel?: boolean }) => ({
  id: o.id, object: 'subscription', customer: o.customer, status: o.status ?? 'active', cancel_at_period_end: o.cancel ?? false, cancel_at: null,
  metadata: o.userId ? { user_id: o.userId } : {},
  items: { data: [{ price: { id: o.price ?? 'price_premium' }, current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] },
});
