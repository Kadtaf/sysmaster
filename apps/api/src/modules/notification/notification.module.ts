import { Module } from '@nestjs/common';
import { EmailSender } from './infrastructure/email-sender';
import { Mailer } from './infrastructure/mailer';
import { NotificationConsumer } from './infrastructure/notification.consumer';
import { PgNotificationRepository } from './infrastructure/pg-notification.repository';
import { PushGateway } from './infrastructure/push-gateway';
import { PushSender } from './infrastructure/push-sender';
import { EmailUnsubscribeController, NotificationController, PushDeviceController } from './interface/notification.controller';

/**
 * Notifications dans l'application, par e-mail et push (docs/03 §2.9). Contexte générique, en couches simples (docs/01 §6) :
 * alimenté par les événements des autres contextes, qu'il ne connaît que par leurs contrats.
 */
@Module({
  controllers: [NotificationController, EmailUnsubscribeController, PushDeviceController],
  providers: [
    PgNotificationRepository, NotificationConsumer, EmailSender, PushSender,
    { provide: Mailer, useFactory: () => Mailer.fromEnv() },
    { provide: PushGateway, useFactory: () => PushGateway.fromEnv() },
  ],
  // Les invitations d'organisation partent par le même fournisseur.
  exports: [Mailer],
})
export class NotificationModule {}
