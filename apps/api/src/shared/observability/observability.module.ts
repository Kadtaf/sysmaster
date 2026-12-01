import { Global, Module, type OnApplicationShutdown } from '@nestjs/common';
import { OutboxMetrics } from './outbox.metrics';
import { shutdownTracing } from './tracing';

@Global()
@Module({ providers: [OutboxMetrics] })
export class ObservabilityModule implements OnApplicationShutdown {
  /** Envoie les derniers spans au collecteur avant l'arrêt (sans effet si le traçage est désactivé). */
  async onApplicationShutdown() {
    await shutdownTracing();
  }
}
