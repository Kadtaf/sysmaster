import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  PublishFrameworkSchema, SaveFrameworkDraftSchema,
  type AdminCertificatePageDto, type AdminCertificationDetailDto, type AdminCertificationDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Roles } from '../../iam/interface/auth.decorators';
import { FrameworkService } from '../application/framework.service';

@ApiTags('certifications (administration)')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class FrameworkController {
  constructor(private readonly frameworks: FrameworkService) {}

  @Get('certifications')
  @ApiOperation({ summary: 'Certifications, avec l’état de leur référentiel et le nombre de certificats' })
  list(): Promise<AdminCertificationDto[]> {
    return this.frameworks.certifications();
  }

  @Get('certifications/:code')
  @ApiOperation({ summary: 'Référentiels d’une certification, brouillon compris, avec ce qui empêche de le publier' })
  detail(@Param('code') code: string): Promise<AdminCertificationDetailDto> {
    return this.frameworks.detail(code);
  }

  @Post('certifications/:code/framework-draft')
  @ApiOperation({ summary: 'Ouvre un brouillon copié de la dernière version ; 409 s’il y en a déjà un' })
  createDraft(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string): Promise<AdminCertificationDetailDto> {
    return this.frameworks.createDraft(code, user.id);
  }

  @Put('certifications/:code/framework-draft')
  @ApiOperation({ summary: 'Enregistre le brouillon : { revision, content } ; 409 s’il a changé depuis sa lecture. Journalisé' })
  saveDraft(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string, @Body() body: unknown): Promise<AdminCertificationDetailDto> {
    const { revision, content } = parse(SaveFrameworkDraftSchema, body ?? {});
    return this.frameworks.saveDraft(code, revision, content, user.id);
  }

  @Post('certifications/:code/framework-draft/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Publie le brouillon relu : { revision, reviewed: true }. Définitif : la version ne change plus. 422 si une compétence n’a pas de preuve. Journalisé' })
  publish(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string, @Body() body: unknown): Promise<AdminCertificationDetailDto> {
    return this.frameworks.publish(code, parse(PublishFrameworkSchema, body ?? {}).revision, user.id);
  }

  @Get('certificates')
  @ApiOperation({ summary: 'Certificats délivrés, par numéro ou nom : ?q=&page=' })
  certificates(@Query('q') q?: string, @Query('page') page?: string): Promise<AdminCertificatePageDto> {
    return this.frameworks.certificates(typeof q === 'string' ? q : '', Math.min(10_000, Math.max(1, Number.parseInt(page ?? '1', 10) || 1)));
  }
}
