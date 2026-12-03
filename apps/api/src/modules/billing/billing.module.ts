import { Module } from '@nestjs/common';
import { AffiliateRepository } from './application/affiliate.ports';
import { AffiliateService } from './application/affiliate.service';
import { PayoutAccountRepository, PayoutAccountService } from './application/payout-account.service';
import { BillingService } from './application/billing.service';
import { MarketplaceRepository } from './application/marketplace.ports';
import { MarketplaceService } from './application/marketplace.service';
import { BillingRepository, PaymentGateway } from './application/ports';
import { PgBillingRepository } from './infrastructure/pg-billing.repository';
import { StripeGateway } from './infrastructure/stripe.gateway';
import { PgAffiliateRepository } from './infrastructure/pg-affiliate.repository';
import { PgMarketplaceRepository } from './infrastructure/pg-marketplace.repository';
import { PgPayoutAccountRepository } from './infrastructure/pg-payout-account.repository';
import { AffiliateController } from './interface/affiliate.controller';
import { BillingController } from './interface/billing.controller';
import { MarketplaceController } from './interface/marketplace.controller';

@Module({
  controllers: [BillingController, AffiliateController, MarketplaceController],
  providers: [
    BillingService,
    AffiliateService,
    PayoutAccountService,
    MarketplaceService,
    { provide: MarketplaceRepository, useClass: PgMarketplaceRepository },
    { provide: PayoutAccountRepository, useClass: PgPayoutAccountRepository },
    { provide: AffiliateRepository, useClass: PgAffiliateRepository },
    { provide: BillingRepository, useClass: PgBillingRepository },
    { provide: PaymentGateway, useFactory: () => StripeGateway.fromEnv() },
  ],
  // Le quota IA lit l'offre de la personne ; l'académie sait si le paiement est ouvert (cours en vente).
  exports: [BillingService, PaymentGateway],
})
export class BillingModule {}
