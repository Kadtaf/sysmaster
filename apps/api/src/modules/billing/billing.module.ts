import { Module } from '@nestjs/common';
import { AffiliateRepository } from './application/affiliate.ports';
import { AffiliateService } from './application/affiliate.service';
import { BillingService } from './application/billing.service';
import { BillingRepository, PaymentGateway } from './application/ports';
import { PgBillingRepository } from './infrastructure/pg-billing.repository';
import { StripeGateway } from './infrastructure/stripe.gateway';
import { PgAffiliateRepository } from './infrastructure/pg-affiliate.repository';
import { AffiliateController } from './interface/affiliate.controller';
import { BillingController } from './interface/billing.controller';

@Module({
  controllers: [BillingController, AffiliateController],
  providers: [
    BillingService,
    AffiliateService,
    { provide: AffiliateRepository, useClass: PgAffiliateRepository },
    { provide: BillingRepository, useClass: PgBillingRepository },
    { provide: PaymentGateway, useFactory: () => StripeGateway.fromEnv() },
  ],
  // Le quota IA lit l'offre de la personne.
  exports: [BillingService],
})
export class BillingModule {}
