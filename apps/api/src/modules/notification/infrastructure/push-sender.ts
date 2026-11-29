import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { Database } from '../../../shared/database.module';
import { MAX_EMAIL_ATTEMPTS, nextAttemptAt } from '../domain/email';
import { pushMessages, readTickets } from '../domain/push';
import { PgNotificationRepository } from './pg-notification.repository';
import { PushGateway } from './push-gateway';

/**
 * Envoie les notifications push préparées, une par transaction (verrou SKIP LOCKED, comme les
 * e-mails). Un téléphone qui n'existe plus pour le service est oublié aussitôt.
 */
@Injectable()
export class PushSender implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PushSender.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<number> | null = null;

  constructor(
    private readonly db: Database,
    private readonly repo: PgNotificationRepository,
    private readonly gateway: PushGateway,
  ) {}

  onApplicationBootstrap() {
    const interval = Number(process.env.PUSH_INTERVAL_MS ?? 15_000);
    if (this.gateway.enabled && interval > 0) {
      this.timer = setInterval(() => void this.run().catch((e) => this.logger.error(e)), interval);
      this.timer.unref();
    }
  }

  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.running;
  }

  run(limit = 50, now = new Date()): Promise<number> {
    this.running ??= this.batch(limit, now).finally(() => (this.running = null));
    return this.running;
  }

  private async batch(limit: number, now: Date): Promise<number> {
    if (!this.gateway.enabled) return 0;
    let sent = 0;
    for (let i = 0; i < limit; i++) {
      const done = await this.db.transaction(async (tx) => {
        const p = await this.repo.nextPush(tx, now, MAX_EMAIL_ATTEMPTS);
        if (!p) return null;
        if (p.tokens.length === 0) {
          await this.repo.drop(tx, p.id); // plus de téléphone (désactivé, compte supprimé) : rien à envoyer
          return false;
        }
        const attempts = p.attempts + 1;
        try {
          const outcome = readTickets(p.tokens, await this.gateway.send(pushMessages(p.tokens, p)));
          if (outcome.staleTokens.length) await this.repo.forgetPushTokens(tx, outcome.staleTokens);
          if (outcome.delivered) {
            await this.repo.markSent(tx, p.id);
            return true;
          }
          if (outcome.retry) await this.repo.markFailed(tx, p.id, attempts, nextAttemptAt(attempts, now));
          else await this.repo.drop(tx, p.id);
          return false;
        } catch (err) {
          // Jamais le jeton dans le journal : seulement l'identifiant de la notification.
          this.logger.warn(`Notification push ${p.id} non envoyée (essai ${attempts}/${MAX_EMAIL_ATTEMPTS}) : ${(err as Error).name}`);
          await this.repo.markFailed(tx, p.id, attempts, nextAttemptAt(attempts, now));
          return false;
        }
      });
      if (done === null) break;
      if (done) sent++;
    }
    return sent;
  }
}
