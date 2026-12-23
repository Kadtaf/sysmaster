import { NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { COMMAND_SEARCH_LIMIT, type CommandDetail, type CommandSummary, type ContentLocale } from '@sysmaster/contracts';
import { copyAllowed, maskedUntilRisksRead } from '../domain/risk-policy';
import { CommandReadRepository } from './ports';

export class SearchCommandsQuery {
  constructor(
    readonly q?: string,
    readonly platform?: string,
    readonly limit = COMMAND_SEARCH_LIMIT,
    readonly locale: ContentLocale = 'fr',
  ) {}
}

@QueryHandler(SearchCommandsQuery)
export class SearchCommandsHandler implements IQueryHandler<SearchCommandsQuery, CommandSummary[]> {
  constructor(private readonly repo: CommandReadRepository) {}
  execute({ q, platform, limit, locale }: SearchCommandsQuery) {
    return this.repo.search(q?.trim() || undefined, platform || undefined, Math.min(Math.max(limit, 1), 100), locale);
  }
}

export class GetCommandQuery {
  constructor(
    readonly slug: string,
    readonly locale: ContentLocale = 'fr',
  ) {}
}

@QueryHandler(GetCommandQuery)
export class GetCommandHandler implements IQueryHandler<GetCommandQuery, CommandDetail> {
  constructor(private readonly repo: CommandReadRepository) {}
  async execute({ slug, locale }: GetCommandQuery): Promise<CommandDetail> {
    const cmd = await this.repo.findBySlug(slug, locale);
    if (!cmd) throw new NotFoundException(`Fiche « ${slug} » introuvable`);
    return {
      ...cmd,
      maskedUntilRisksRead: maskedUntilRisksRead(cmd.riskLevel),
      copyAllowed: copyAllowed(cmd.riskLevel),
    };
  }
}
