import { Controller, Get, Param, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CommandDetail, CommandSummary } from '@sysmaster/contracts';
import { Public } from '../../iam/interface/auth.decorators';
import { GetCommandQuery, SearchCommandsQuery } from '../application/queries';

@ApiTags('knowledge-base')
@Public()
@Controller('kb/commands')
export class KnowledgeController {
  constructor(private readonly queries: QueryBus) {}

  @Get()
  @ApiOperation({ summary: 'Recherche de fiches commandes (50 résultats par défaut, 100 au plus avec limit)' })
  search(@Query('q') q?: string, @Query('platform') platform?: string, @Query('limit') limit?: string): Promise<CommandSummary[]> {
    // Entier attendu ; toute autre valeur garde la limite par défaut (le gestionnaire borne à 100).
    const n = limit && /^\d{1,3}$/.test(limit) ? Number(limit) : undefined;
    return this.queries.execute(new SearchCommandsQuery(q, platform, n));
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Fiche complète : pourquoi, comment, quand, risques, alternatives, sources' })
  get(@Param('slug') slug: string): Promise<CommandDetail> {
    return this.queries.execute(new GetCommandQuery(slug));
  }
}
