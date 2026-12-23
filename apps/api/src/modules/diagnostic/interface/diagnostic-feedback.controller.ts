import { BadRequestException, Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DiagnosticFeedbackSchema, PLATFORMS, type CalibrationReportDto, type DiagnosticFeedbackDto, type DiagnosticSessionSummaryDto, type Platform } from '@sysmaster/contracts';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Roles } from '../../iam/interface/auth.decorators';
import { requestLocale } from '../../../shared/i18n/localize';
import { CalibrationReportQuery, ListMySessionsQuery, RecordFeedbackCommand } from '../application/feedback';

@ApiTags('diagnostic')
@Controller('diagnostic')
export class DiagnosticFeedbackController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get('sessions')
  @ApiOperation({ summary: 'Mes diagnostics des 30 derniers jours, avec mon retour éventuel' })
  mine(@CurrentUser() user: AuthenticatedUser, @Headers('accept-language') lang?: string): Promise<DiagnosticSessionSummaryDto[]> {
    return this.queries.execute(new ListMySessionsQuery(user.id, new Date(), requestLocale(lang)));
  }

  @Post('sessions/:id/feedback')
  @ApiOperation({ summary: 'Retour du propriétaire : la piste a-t-elle résolu le problème ?' })
  feedback(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DiagnosticFeedbackDto> {
    const parsed = DiagnosticFeedbackSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    return this.commands.execute(new RecordFeedbackCommand(id, user.id, parsed.data));
  }

  @Get('calibration')
  @Roles('reviewer', 'admin')
  @ApiOperation({ summary: 'Rapport de calibration du moteur à partir des retours (propositions pour les relecteurs)' })
  calibration(@Query('platform') platform = 'windows', @Query('days') days = '180'): Promise<CalibrationReportDto> {
    if (!(PLATFORMS as readonly string[]).includes(platform)) throw new BadRequestException('Plateforme inconnue.');
    const n = Number(days);
    if (!Number.isInteger(n) || n < 7 || n > 365) throw new BadRequestException('La période va de 7 à 365 jours.');
    return this.queries.execute(new CalibrationReportQuery(platform as Platform, n));
  }
}
