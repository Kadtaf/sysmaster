import { timingSafeEqual } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import { DEV_AI_TOKEN } from './production-config';

/** Jeton partagé entre l'API cœur et le service IA (en-tête `x-ai-token`), comparé en temps constant. */
export function assertServiceToken(given: string | undefined): void {
  const expected = Buffer.from(process.env.AI_SERVICE_TOKEN ?? DEV_AI_TOKEN);
  const g = Buffer.from(given ?? '');
  if (g.length !== expected.length || !timingSafeEqual(g, expected)) throw new UnauthorizedException('Jeton de service invalide');
}
