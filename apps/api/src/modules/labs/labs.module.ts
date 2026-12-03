import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { LabsService } from './application/labs.service';
import { LabRepository } from './application/ports';
import { PgLabRepository } from './infrastructure/pg-lab.repository';
import { LabInstancesController, LabsController } from './interface/labs.controller';

/**
 * Labs virtuels. Premier runtime : la simulation (machine en JSON, commandes interprétées par
 * le domaine). Les runtimes réels (conteneur, micro-VM) viendront derrière le même service.
 */
@Module({
  // Les plafonds de l'offre (catégories, heures par mois) s'appliquent à l'ouverture d'une session.
  imports: [BillingModule],
  controllers: [LabsController, LabInstancesController],
  providers: [LabsService, { provide: LabRepository, useClass: PgLabRepository }],
})
export class LabsModule {}
