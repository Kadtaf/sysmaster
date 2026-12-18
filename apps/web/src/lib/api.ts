import { redirect } from 'next/navigation';

/**
 * Accès à l'API. Côté serveur on utilise l'URL interne (réseau Docker), côté navigateur l'URL publique.
 */
const serverBase = process.env.API_URL_INTERNAL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
export const publicApiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export class ApiUnavailableError extends Error {}

/** 402 : contenu payant (leçon d'un cours vendu sur la marketplace). */
export class PaymentRequiredError extends Error {
  constructor(readonly body: Record<string, unknown>) {
    super(typeof body.message === 'string' ? body.message : 'Contenu payant');
  }
}

export async function apiGet<T>(path: string, accessToken?: string): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${serverBase}${path}`, {
      cache: 'no-store',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
  } catch {
    throw new ApiUnavailableError(`API injoignable (${serverBase})`);
  }
  if (res.status === 404 || res.status === 401) return null;
  if (res.status === 402) throw new PaymentRequiredError(await res.json().catch(() => ({})));
  if (res.status === 403) {
    // L'organisation de l'adresse exige son SSO : la session ouverte autrement ne donne rien.
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    if (body.code === 'sso_required') redirect('/connexion/sso-requis');
    throw new Error(`API 403 sur ${path}`);
  }
  if (!res.ok) throw new Error(`API ${res.status} sur ${path}`);
  return (await res.json()) as T;
}
