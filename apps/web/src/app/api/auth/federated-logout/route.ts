import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import type { NextRequest } from 'next/server';
import { keycloakLogoutUrl } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const token = await getToken({ req });
  const home = process.env.NEXTAUTH_URL ?? new URL('/', req.url).origin;
  // Page de retour facultative, toujours interne (pas de redirection ouverte vers un site tiers).
  const next = req.nextUrl.searchParams.get('next');
  const target = next?.startsWith('/') && !next.startsWith('//') ? new URL(next, home).toString() : home;
  return NextResponse.json({ url: keycloakLogoutUrl(token?.idToken, target) });
}
