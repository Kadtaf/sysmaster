import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  PlacementStartSchema, PlacementSubmissionSchema,
  type PlacementResultDto, type PlacementSessionDto, type PlacementTopicDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Public } from '../../iam/interface/auth.decorators';
import { PlacementService } from '../application/placement.service';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';

@ApiTags('positionnement')
@Controller('placement')
export class PlacementController {
  constructor(private readonly placement: PlacementService) {}

  @Public()
  @Get('topics')
  @ApiOperation({ summary: 'Domaines où un test de positionnement est possible' })
  topics(): Promise<PlacementTopicDto[]> {
    return this.placement.topics();
  }

  @ApiBearerAuth()
  @Get('mine')
  @ApiOperation({ summary: 'Mon dernier résultat par domaine, avec les recommandations' })
  mine(@CurrentUser() user: AuthenticatedUser): Promise<PlacementResultDto[]> {
    return this.placement.mine(user.id);
  }

  @ApiBearerAuth()
  @Post()
  @RateLimit(LIMITS.placement)
  @ApiOperation({ summary: 'Commencer un test : quelques questions relues par niveau, sans les réponses' })
  start(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<PlacementSessionDto> {
    return this.placement.start(user, parse(PlacementStartSchema, body).platform);
  }

  @ApiBearerAuth()
  @Post(':id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rendre le test : niveau estimé et recommandations (les bonnes réponses ne sont pas montrées)' })
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<PlacementResultDto> {
    return this.placement.submit(user, id, parse(PlacementSubmissionSchema, body).answers);
  }
}
