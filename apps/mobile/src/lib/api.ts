import type { ContentCache } from './cache';

type Fetch = typeof fetch;

export class NotFoundError extends Error {}
export class SignInRequiredError extends Error {}
/** Erreur métier renvoyée par l'API (409 leçon verrouillée, 402 offre insuffisante…). */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export class OfflineError extends Error {}
/** Délai dépassé : traité comme une absence de réseau (copie locale si elle existe). */
export class TimeoutError extends OfflineError {}

export interface ApiResult<T> {
  data: T;
  /** Renseigné quand la réponse vient du stockage local, faute de réseau. */
  offlineSince: string | null;
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Jeton d'accès courant (null si déconnecté) ; force=true après un 401. */
  accessToken: (options?: { force?: boolean }) => Promise<string | null>;
  cache: ContentCache;
  http?: Fetch;
  timeoutMs?: number;
  /** Langue de l'application, envoyée dans Accept-Language : l'API répond avec ses messages dans cette langue. */
  acceptLanguage?: () => string;
}

export class ApiClient {
  private readonly http: Fetch;
  constructor(private readonly options: ApiClientOptions) {
    this.http = options.http ?? fetch;
  }

  async get<T>(path: string): Promise<ApiResult<T>> {
    let res: Response;
    try {
      res = await this.send(path, 'GET');
    } catch (e) {
      if (!(e instanceof OfflineError)) throw e;
      const cached = await this.options.cache.read<T>(path);
      if (cached) return { data: cached.data, offlineSince: cached.savedAt };
      throw e;
    }
    const data = (await this.read(res, path)) as T;
    await this.options.cache.write(path, data);
    return { data, offlineSince: null };
  }

  /** Jamais mis en cache : réponses de l'assistant et diagnostics ne sont pas copiés sur le téléphone. */
  async post<T>(path: string, body?: unknown, options: { timeoutMs?: number } = {}): Promise<T> {
    const res = await this.send(path, 'POST', body, options.timeoutMs);
    return (await this.read(res, path)) as T;
  }

  /** Envoi d'un fichier (multipart) ; jamais mis en cache non plus. */
  async postForm<T>(path: string, form: FormData, options: { timeoutMs?: number } = {}): Promise<T> {
    const res = await this.send(path, 'POST', form, options.timeoutMs);
    return (await this.read(res, path)) as T;
  }

  async put<T = null>(path: string, body?: unknown): Promise<T> {
    const res = await this.send(path, 'PUT', body);
    return (await this.read(res, path)) as T;
  }

  async delete<T = null>(path: string, body?: unknown): Promise<T> {
    const res = await this.send(path, 'DELETE', body);
    return (await this.read(res, path)) as T;
  }

  private async send(path: string, method: string, body?: unknown, timeoutMs?: number, retried = false): Promise<Response> {
    const token = await this.options.accessToken(retried ? { force: true } : undefined).catch(() => null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs ?? this.options.timeoutMs ?? 15_000);
    // Un formulaire part tel quel : le moteur HTTP pose lui-même l'en-tête multipart et sa frontière.
    const form = typeof FormData !== 'undefined' && body instanceof FormData;
    let res: Response;
    try {
      res = await this.http(`${this.options.baseUrl}${path}`, {
        method,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(this.options.acceptLanguage ? { 'Accept-Language': this.options.acceptLanguage() } : {}),
          ...(body !== undefined && !form ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: form ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      if (controller.signal.aborted) throw new TimeoutError('SysMaster n’a pas répondu à temps.');
      throw new OfflineError('Pas de connexion à SysMaster.');
    } finally {
      clearTimeout(timer);
    }
    // Jeton refusé (expiré entre-temps, clés tournées) : un seul nouvel essai avec un jeton rafraîchi.
    if (res.status === 401 && token && !retried) return this.send(path, method, body, timeoutMs, true);
    return res;
  }

  private async read(res: Response, path: string): Promise<unknown> {
    if (res.ok) return res.status === 204 ? null : res.json();
    if (res.status === 401) throw new SignInRequiredError('Connectez-vous pour continuer.');
    if (res.status === 404) throw new NotFoundError(`Introuvable : ${path}`);
    let message = `Erreur ${res.status}`;
    try {
      const body = (await res.json()) as { message?: string | string[] };
      if (body.message) message = Array.isArray(body.message) ? body.message.join(' ') : body.message;
    } catch { /* corps non JSON */ }
    throw new ApiError(res.status, message);
  }
}

/** Les recommandations du tableau de bord pointent vers des pages web : leur équivalent dans l'application. */
export function appRouteFor(href: string): string | null {
  if (href === '/positionnement') return href;
  const m = /^\/(parcours|cours|commandes)(\/[^?#]*)?$/.exec(href);
  if (!m) return null;
  if (m[1] === 'parcours' && !m[2]) return '/academie';
  return href;
}
