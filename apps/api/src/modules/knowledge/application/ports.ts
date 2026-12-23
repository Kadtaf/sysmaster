import type { CommandDetail, CommandSummary, ContentLocale } from '@sysmaster/contracts';

export type CommandRecord = Omit<CommandDetail, 'maskedUntilRisksRead' | 'copyAllowed'>;

export abstract class CommandReadRepository {
  /** locale : langue de l'interface ; la traduction est servie (et cherchée) si elle existe. */
  abstract search(q: string | undefined, platform: string | undefined, limit: number, locale: ContentLocale): Promise<CommandSummary[]>;
  abstract findBySlug(slug: string, locale: ContentLocale): Promise<CommandRecord | null>;
}
