import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { RedirectDto } from '@sysmaster/contracts';
import { webUrl } from '../../../shared/web/web-url';
import { PaymentGateway } from './ports';

export interface PayoutAccount {
  accountId: string;
  payoutsEnabled: boolean;
}

export abstract class PayoutAccountRepository {
  abstract get(userId: string): Promise<PayoutAccount | null>;
  /** Enregistre le compte créé chez Stripe ; garde le premier si deux demandes se croisent. */
  abstract create(userId: string, accountId: string): Promise<PayoutAccount>;
  abstract setPayoutsEnabled(userId: string, enabled: boolean): Promise<void>;
}

/**
 * Compte de versement Stripe Connect (Express) d'une personne, commun à l'affiliation et aux ventes
 * de la marketplace. Identité et coordonnées bancaires sont saisies chez Stripe, jamais ici.
 */
@Injectable()
export class PayoutAccountService {
  private readonly logger = new Logger(PayoutAccountService.name);

  constructor(
    private readonly repo: PayoutAccountRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  /** État du compte, relu chez Stripe quand le paiement est ouvert (la personne le complète là-bas). */
  async current(userId: string): Promise<PayoutAccount | null> {
    const a = await this.repo.get(userId);
    if (!a || !this.gateway.enabled) return a;
    try {
      const enabled = await this.gateway.connectPayoutsEnabled(a.accountId);
      if (enabled !== a.payoutsEnabled) await this.repo.setPayoutsEnabled(userId, enabled);
      return { ...a, payoutsEnabled: enabled };
    } catch (err) {
      this.logger.warn(`Compte de versement ${a.accountId} illisible : ${(err as Error).message}`);
      return a;
    }
  }

  /** Formulaire Stripe (compte créé au premier passage), ou espace Stripe une fois le compte prêt. */
  async link(userId: string, page: '/affiliation' | '/vendre'): Promise<RedirectDto> {
    if (!this.gateway.enabled) throw new ServiceUnavailableException('Le paiement en ligne n’est pas encore ouvert : les versements aussi.');
    const a = (await this.repo.get(userId)) ?? (await this.repo.create(userId, await this.gateway.createConnectAccount(userId)));
    if (a.payoutsEnabled) return { url: await this.gateway.connectDashboardLink(a.accountId) };
    const url = `${webUrl()}${page}`;
    return { url: await this.gateway.connectOnboardingLink(a.accountId, `${url}?versements=relancer`, `${url}?versements=retour`) };
  }
}
