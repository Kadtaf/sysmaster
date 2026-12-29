import { Body, Controller, Get, Headers, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SetSkillPassportSchema, type MySkillPassportDto, type SkillPassportDto } from '@sysmaster/contracts';
import { requestLocale } from '../../../shared/i18n/localize';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Public } from '../../iam/interface/auth.decorators';
import { CertificationService } from '../application/certification.service';

@ApiTags('certifications')
@Controller()
export class PassportController {
  constructor(private readonly certs: CertificationService) {}

  @ApiBearerAuth()
  @Get('me/skill-passport')
  @ApiOperation({ summary: 'Mon passeport public : { token }, null s’il est désactivé (par défaut)' })
  mine(@CurrentUser() user: AuthenticatedUser): Promise<MySkillPassportDto> {
    return this.certs.myPassport(user);
  }

  @ApiBearerAuth()
  @Put('me/skill-passport')
  @ApiOperation({ summary: 'Active ou désactive mon passeport : { enabled }. Désactiver rend l’ancien lien inutilisable ; réactiver en crée un autre' })
  set(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<MySkillPassportDto> {
    return this.certs.setPassport(user, parse(SetSkillPassportSchema, body ?? {}).enabled);
  }

  @Public()
  @Get('skill-passports/:token')
  @RateLimit(LIMITS.skillPassport)
  @ApiOperation({
    summary: 'Passeport public : nom du titulaire et ses certificats valides, bien signés et au nom public, avec leurs compétences. Ni score, ni échec, ni adresse. 404 : passeport inconnu ou désactivé',
  })
  view(@Param('token') token: string, @Headers('accept-language') lang?: string): Promise<SkillPassportDto> {
    return this.certs.passport(token, requestLocale(lang));
  }
}
