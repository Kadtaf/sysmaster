import { Injectable, Logger } from '@nestjs/common';
import type { PushMessage, PushTicket } from '../domain/push';

export interface PushSettings {
  enabled: boolean;
  /** Jeton d'accès Expo, exigé seulement si la « sécurité renforcée des notifications » est activée sur le projet. */
  accessToken?: string;
  url?: string;
  http?: typeof fetch;
  timeoutMs?: number;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/**
 * Envoi par le service de notifications d'Expo, qui relaie vers Apple (APNs) et Google (FCM).
 * Fermé tant que PUSH_ENABLED n'est pas « true » : c'est un sous-traitant de plus, à déclarer
 * (docs/08 §3). Aucune notification push n'est alors préparée.
 */
@Injectable()
export class PushGateway {
  private readonly logger = new Logger(PushGateway.name);
  readonly enabled: boolean;
  private readonly http: typeof fetch;

  constructor(private readonly settings: PushSettings) {
    this.enabled = settings.enabled;
    this.http = settings.http ?? fetch;
    if (!this.enabled) this.logger.log('Notifications push désactivées : PUSH_ENABLED absent.');
  }

  static fromEnv(env = process.env) {
    return new PushGateway({ enabled: env.PUSH_ENABLED === 'true', accessToken: env.EXPO_ACCESS_TOKEN || undefined });
  }

  /** Un ticket par message, dans le même ordre. Lève une erreur si le service ne répond pas. */
  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    if (!this.enabled) throw new Error('Notifications push désactivées.');
    const res = await this.http(this.settings.url ?? EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.settings.accessToken ? { Authorization: `Bearer ${this.settings.accessToken}` } : {}),
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(this.settings.timeoutMs ?? 10_000),
    });
    if (!res.ok) throw new Error(`Service de notifications : HTTP ${res.status}`);
    const body = (await res.json()) as { data?: PushTicket[] };
    return Array.isArray(body.data) ? body.data : [];
  }
}
