import { NextResponse, type NextRequest } from 'next/server';
import { encode, getToken } from 'next-auth/jwt';
import { MIDDLEWARE_REFRESH_MARGIN_S, needsRefresh, refreshAccessToken } from '@/lib/auth';

/**
 * Rafraîchit le jeton d'accès AVANT le rendu serveur, et enregistre le nouveau cookie de session.
 *
 * Keycloak fait tourner le jeton de rafraîchissement (il ne sert qu'une fois, docs/06-authentification.md).
 * Une page serveur qui appelle getServerSession ne peut pas écrire de cookie : si c'était elle qui
 * rafraîchissait, elle consommerait le jeton et jetterait le suivant ; le navigateur, resté sur l'ancien,
 * échouerait ensuite (« Jeton invalide ou expiré »). Ici, le rafraîchissement a lieu une seule fois, plus tôt
 * que dans le rappel `jwt` (MIDDLEWARE_REFRESH_MARGIN_S), et son résultat est transmis à la page et au navigateur.
 */

const secret = process.env.NEXTAUTH_SECRET;
const secure = (process.env.NEXTAUTH_URL ?? '').startsWith('https://');
const cookieName = secure ? '__Secure-next-auth.session-token' : 'next-auth.session-token';
/** Durée de session par défaut de NextAuth (authOptions.session.maxAge n'est pas réglé). */
const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60;
/** Même découpage que NextAuth : 4096 octets moins l'enveloppe estimée d'un cookie. */
const CHUNK_SIZE = 4096 - 163;

function chunk(value: string): { name: string; value: string }[] {
  if (value.length <= CHUNK_SIZE) return [{ name: cookieName, value }];
  const parts: { name: string; value: string }[] = [];
  for (let i = 0; i * CHUNK_SIZE < value.length; i++) {
    parts.push({ name: `${cookieName}.${i}`, value: value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE) });
  }
  return parts;
}

export async function middleware(req: NextRequest) {
  if (!secret) return NextResponse.next();
  const token = await getToken({ req, secret, secureCookie: secure });
  if (!token?.refreshToken || !needsRefresh(token, MIDDLEWARE_REFRESH_MARGIN_S)) return NextResponse.next();

  const refreshed = await refreshAccessToken(token);
  const parts = chunk(await encode({ token: refreshed, secret, maxAge: SESSION_MAX_AGE_S }));
  const names = new Set(parts.map((p) => p.name));
  const stale = req.cookies
    .getAll()
    .map((c) => c.name)
    .filter((n) => (n === cookieName || n.startsWith(`${cookieName}.`)) && !names.has(n));

  // Requête transmise à la page : elle lit le nouveau jeton et n'a plus besoin de rafraîchir.
  for (const n of stale) req.cookies.delete(n);
  for (const p of parts) req.cookies.set(p.name, p.value);
  const res = NextResponse.next({ request: { headers: req.headers } });

  // Réponse : le navigateur garde le nouveau jeton.
  const options = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure };
  for (const n of stale) res.cookies.set(n, '', { ...options, maxAge: 0 });
  for (const p of parts) res.cookies.set(p.name, p.value, { ...options, maxAge: SESSION_MAX_AGE_S });
  return res;
}

export const config = {
  // Runtime Node.js : lib/auth décode les jetons avec Buffer.
  runtime: 'nodejs',
  // Pas sur /api/auth (NextAuth y écrit lui-même le cookie), ni sur les fichiers statiques.
  matcher: ['/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)'],
};
