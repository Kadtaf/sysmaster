import { Module } from '@nestjs/common';
import { AffiliateRepository } from './application/affiliate.ports';
import { AffiliateService } from './application/affiliate.service';
import { PayoutAccountRepository, PayoutAccountService } from './application/payout-account.service';
import { BillingService } from './application/billing.service';
import { BillingRepository, PaymentGateway } from './application/ports';
import { PgBillingRepository } from './infrastructure/pg-billing.repository';
import { StripeGateway } from './infrastructure/stripe.gateway';
import { PgAffiliateRepository } from './infrastructure/pg-affiliate.repository';
import { PgPayoutAccountRepository } from './infrastructure/pg-payout-account.repository';
import { AffiliateController } from './interface/affiliate.controller';
import { BillingController } from './interface/billing.controller';

@Module({
  controllers: [BillingController, AffiliateController],
  providers: [
    BillingService,
    AffiliateService,
    PayoutAccountService,
    { provide: PayoutAccountRepository, useClass: PgPayoutAccountRepository },
    { provide: AffiliateRepository, useClass: PgAffiliateRepository },
    { provide: BillingRepository, useClass: PgBillingRepository },
    { provide: PaymentGateway, useFactory: () => StripeGateway.fromEnv() },
  ],
  // Le quota IA lit l'offre de la personne.
  exports: [BillingService],
})
export class BillingModule {}
