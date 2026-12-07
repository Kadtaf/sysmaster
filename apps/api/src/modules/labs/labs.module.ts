import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { LabsService } from './application/labs.service';
import { LabRepository } from './application/ports';
import { LabRehearsal } from './application/rehearsal';
import { LabRuntime } from './application/runtime';
import { KubernetesLabRuntime } from './infrastructure/kubernetes.runtime';
import { PgLabRepository } from './infrastructure/pg-lab.repository';
import { LabInstancesController, LabsController } from './interface/labs.controller';

/**
 * Labs virtuels. Deux runtimes derrière le même service : la simulation (machine en JSON, commandes
 * interprétées par le domaine) et la machine réelle (un pod isolé par session dans Kubernetes,
 * fermée tant que LAB_RUNTIME n'est pas configuré).
 */
@Module({
  // Les plafonds de l'offre (catégories, heures par mois) s'appliquent à l'ouverture d'une session.
  imports: [BillingModule],
  controllers: [LabsController, LabInstancesController],
  providers: [
    LabsService,
    { provide: LabRepository, useClass: PgLabRepository },
    { provide: LabRuntime, useFactory: () => KubernetesLabRuntime.fromEnv() },
    LabRehearsal,
  ],
  // Le back-office répète un lab sur machine réelle avant de le publier.
  exports: [LabRehearsal],
})
export class LabsModule {}
