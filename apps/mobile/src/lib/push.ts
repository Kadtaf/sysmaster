import type { ApiClient } from './api';
import type { SecretStore } from './auth/session';

/** Ce que l'application utilise du système de notifications (remplaçable dans les tests). */
export interface NotificationsPort {
  /** Identifiant du projet Expo (EAS) : sans lui, pas de jeton possible (build non relié à un compte Expo). */
  projectId: string | null;
  platform: 'ios' | 'android' | 'other';
  permission(): Promise<'granted' | 'denied' | 'undetermined'>;
  requestPermission(): Promise<'granted' | 'denied' | 'undetermined'>;
  expoPushToken(projectId: string): Promise<string>;
}

/**
 * État des notifications sur ce téléphone, du point de vue de la personne :
 * - unavailable : cette version de l'application ne peut pas en recevoir (pas encore publiée, simulateur) ;
 * - closed : l'envoi n'est pas encore ouvert sur la plateforme ;
 * - denied : refusées dans les réglages du téléphone ;
 * - off / on.
 */
export type PushState = 'unavailable' | 'closed' | 'denied' | 'off' | 'on';

export const PUSH_TOKEN_KEY = 'sysmaster.push-token';

interface Saved { token: string; userId: string }

/**
 * Notifications push, activées seulement à la demande de la personne (bouton dans Compte) : la
 * permission du système n'est jamais demandée au lancement. Le jeton et le compte qui l'a enregistré
 * sont gardés dans le trousseau, pour retirer ce téléphone à la déconnexion, ou au compte suivant si
 * la session a expiré entre-temps (sinon le téléphone recevrait encore les notifications de l'ancien compte).
 */
export class PushRegistration {
  constructor(private readonly api: ApiClient, private readonly store: SecretStore, private readonly port: NotificationsPort) {}

  private get supported() {
    return this.port.projectId !== null && this.port.platform !== 'other';
  }

  private async saved(): Promise<Saved | null> {
    try {
      const v = JSON.parse((await this.store.get(PUSH_TOKEN_KEY)) ?? 'null') as Saved | null;
      return v && typeof v.token === 'string' && typeof v.userId === 'string' ? v : null;
    } catch {
      return null;
    }
  }

  private async register(userId: string): Promise<void> {
    const token = await this.port.expoPushToken(this.port.projectId!);
    await this.api.put('/me/push-devices', { token, platform: this.port.platform });
    await this.store.set(PUSH_TOKEN_KEY, JSON.stringify({ token, userId } satisfies Saved));
  }

  async state(userId: string): Promise<PushState> {
    if (!this.supported) return 'unavailable';
    const { data } = await this.api.get<{ pushEnabled: boolean; devices: number }>('/me/push-devices');
    if (!data.pushEnabled) return 'closed';
    if ((await this.port.permission()) === 'denied') return 'denied';
    return (await this.saved())?.userId === userId ? 'on' : 'off';
  }

  async enable(userId: string): Promise<PushState> {
    if (!this.supported) return 'unavailable';
    if ((await this.port.requestPermission()) !== 'granted') return 'denied';
    await this.register(userId);
    return 'on';
  }

  /** Retire ce téléphone. Sans réseau, le jeton est quand même oublié ici ; le serveur l'efface après 9 mois sans nouvelles. */
  async disable(): Promise<PushState> {
    const saved = await this.saved();
    if (saved) {
      await this.api.delete('/me/push-devices', { token: saved.token }).catch(() => undefined);
      await this.store.delete(PUSH_TOKEN_KEY);
    }
    return this.supported ? 'off' : 'unavailable';
  }

  /**
   * Après la connexion. Même compte : l'enregistrement est rafraîchi (le jeton peut changer, et le
   * serveur note que le téléphone sert encore). Autre compte : le téléphone est d'abord rattaché au
   * compte connecté (seul moyen de le retirer à l'ancien, dont la session a expiré), puis retiré.
   */
  async afterSignIn(userId: string): Promise<void> {
    const saved = await this.saved();
    if (!saved) return;
    if (saved.userId !== userId) {
      await this.api.put('/me/push-devices', { token: saved.token, platform: this.port.platform === 'other' ? 'android' : this.port.platform });
      await this.api.delete('/me/push-devices', { token: saved.token });
      await this.store.delete(PUSH_TOKEN_KEY);
      return;
    }
    if (this.supported && (await this.port.permission()) === 'granted') await this.register(userId);
  }
}
