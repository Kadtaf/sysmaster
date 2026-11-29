/**
 * Notifications push. Le message passe par le service Expo, puis par Apple ou Google, et s'affiche
 * sur l'écran verrouillé : il ne contient donc que le titre de la notification (« Nouvelle réponse à
 * votre sujet »), jamais le texte, un nom ou un titre de sujet. Le détail s'ouvre dans l'application.
 */
import type { NotificationType } from '@sysmaster/contracts';

/**
 * Activée par défaut pour tous les types : la personne l'a demandée en activant les notifications
 * dans l'application (et en l'acceptant sur son téléphone) ; chaque type se coupe ensuite.
 */
export function pushByDefault(_type: NotificationType): boolean {
  return true;
}

export interface PushMessage {
  to: string;
  title: string;
  /** Chemin interne ouvert au toucher (l'application le traduit en écran ou l'ouvre sur le site). */
  data: { href: string | null };
  sound: 'default';
  priority: 'high';
}

export function pushMessages(tokens: string[], n: { title: string; href: string | null }): PushMessage[] {
  return tokens.map((to) => ({ to, title: n.title, data: { href: n.href }, sound: 'default', priority: 'high' }));
}

/** Réponse du service Expo pour un message (« ticket »). */
export type PushTicket = { status: 'ok'; id?: string } | { status: 'error'; message?: string; details?: { error?: string } };

/** Erreurs qu'un nouvel essai peut régler plus tard. Les autres sont définitives pour ce message. */
const RETRYABLE = new Set(['MessageRateExceeded']);

export interface PushOutcome {
  /** Au moins un téléphone a accepté le message. */
  delivered: boolean;
  /** Personne n'a reçu le message, mais un nouvel essai peut aboutir. */
  retry: boolean;
  /** Jetons à oublier : l'application a été désinstallée ou les notifications coupées sur le téléphone. */
  staleTokens: string[];
}

export function readTickets(tokens: string[], tickets: PushTicket[]): PushOutcome {
  const staleTokens: string[] = [];
  let delivered = false;
  let retry = false;
  tokens.forEach((token, i) => {
    const t = tickets[i];
    if (!t) { retry = true; return; }
    if (t.status === 'ok') { delivered = true; return; }
    const code = t.details?.error ?? '';
    if (code === 'DeviceNotRegistered') staleTokens.push(token);
    else if (RETRYABLE.has(code)) retry = true;
  });
  return { delivered, retry: !delivered && retry, staleTokens };
}
