import { Controller, Get, Headers, Param, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CommandDetail, CommandSummary } from '@sysmaster/contracts';
import { Public } from '../../iam/interface/auth.decorators';
import { GetCommandQuery, SearchCommandsQuery } from '../application/queries';
import { requestLocale } from '../../../shared/i18n/localize';

@ApiTags('knowledge-base')
@Public()
@Controller('kb/commands')
export class KnowledgeController {
  constructor(private readonly queries: QueryBus) {}

  @Get()
  @ApiOperation({ summary: 'Recherche de fiches commandes (50 résultats par défaut, 100 au plus avec limit)' })
  search(
    @Query('q') q?: string,
    @Query('platform') platform?: string,
    @Query('limit') limit?: string,
    @Headers('accept-language') lang?: string,
  ): Promise<CommandSummary[]> {
    // Entier attendu ; toute autre valeur garde la limite par défaut (le gestionnaire borne à 100).
    const n = limit && /^\d{1,3}$/.test(limit) ? Number(limit) : undefined;
    return this.queries.execute(new SearchCommandsQuery(q, platform, n, requestLocale(lang)));
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Fiche complète : pourquoi, comment, quand, risques, alternatives, sources (traduite selon Accept-Language si une traduction existe)' })
  get(@Param('slug') slug: string, @Headers('accept-language') lang?: string): Promise<CommandDetail> {
    return this.queries.execute(new GetCommandQuery(slug, requestLocale(lang)));
  }
}
