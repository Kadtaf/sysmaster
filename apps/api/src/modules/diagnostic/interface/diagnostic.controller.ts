import { BadRequestException, Body, Controller, Get, Headers, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AnalyzeRequestSchema, PLATFORMS, SCREENSHOT_UPLOAD_MAX_BYTES, type AnalyzeResponse, type ScreenshotReadingDto, type SymptomDto } from '@sysmaster/contracts';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, OptionalAuth, Public } from '../../iam/interface/auth.decorators';
import { AnalyzeProblemCommand } from '../application/analyze-problem.command';
import { ListSymptomsQuery } from '../application/list-symptoms.query';
import { ReadScreenshotCommand, type UploadedImage } from '../application/read-screenshot.command';
import { requestLocale } from '../../../shared/i18n/localize';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';

@ApiTags('diagnostic')
@Controller('diagnostic')
export class DiagnosticController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get('symptoms')
  @Public()
  @ApiOperation({ summary: 'Symptômes connus pour une plateforme' })
  symptoms(@Query('platform') platform = 'windows', @Headers('accept-language') lang?: string): Promise<SymptomDto[]> {
    // Une plateforme inconnue ferait échouer la conversion en type Postgres (500) : on répond 400.
    if (!(PLATFORMS as readonly string[]).includes(platform)) throw new BadRequestException('Plateforme inconnue.');
    return this.queries.execute(new ListSymptomsQuery(platform, requestLocale(lang)));
  }

  @Post('analyze')
  @RateLimit(LIMITS.ai)
  @OptionalAuth()
  @ApiOperation({ summary: 'Analyse un problème et renvoie les causes probables expliquées' })
  analyze(@Body() body: unknown, @CurrentUser() user: AuthenticatedUser | null, @Headers('accept-language') lang?: string): Promise<AnalyzeResponse> {
    const parsed = AnalyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    }
    // Anonyme possible ; si l'utilisateur est connecté, la session est rattachée à son historique.
    return this.commands.execute(new AnalyzeProblemCommand(parsed.data, user, requestLocale(lang)));
  }

  @Post('screenshot')
  @RateLimit(LIMITS.ai)
  // Image gardée en mémoire le temps de la requête, jamais écrite sur disque ; au-delà de 5 Mo : 413.
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: SCREENSHOT_UPLOAD_MAX_BYTES, files: 1, fields: 2 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Recopie et décrit une capture d’écran avec le modèle de vision (connecté, quota IA)' })
  screenshot(
    @UploadedFile() image: UploadedImage | undefined,
    @Body('platform') platform: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('accept-language') lang?: string,
  ): Promise<ScreenshotReadingDto> {
    return this.commands.execute(new ReadScreenshotCommand(user, platform, image, requestLocale(lang)));
  }
}
