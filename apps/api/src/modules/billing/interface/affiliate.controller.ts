import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminAffiliateUpdateSchema, AffiliateJoinSchema, ReferralClaimSchema, VoidCommissionSchema,
  type AdminAffiliateCommissionDto, type AdminAffiliateDto, type AffiliateProgramDto, type AffiliateStatusDto, type InvitationDto, type RedirectDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Public, Roles } from '../../iam/interface/auth.decorators';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';
import { AffiliateService } from '../application/affiliate.service';

@ApiTags('affiliation')
@Controller()
export class AffiliateController {
  constructor(private readonly affiliates: AffiliateService) {}

  @Public()
  @Get('affiliate-program')
  @ApiOperation({ summary: 'Règles du programme d’affiliation (commission, durée, délai, minimum de versement)' })
  program(): AffiliateProgramDto {
    return this.affiliates.program();
  }

  @Public()
  @Get('invitations/:code')
  @RateLimit(LIMITS.referral)
  @ApiOperation({ summary: 'Invitation d’un affilié : valable ou non, et son nom abrégé' })
  invitation(@Param('code') code: string): Promise<InvitationDto> {
    return this.affiliates.invitation(code);
  }

  @ApiBearerAuth()
  @Get('me/affiliate')
  @ApiOperation({ summary: 'Mon affiliation : lien, filleuls (nombre seulement), commissions, versements' })
  status(@CurrentUser() user: AuthenticatedUser): Promise<AffiliateStatusDto> {
    return this.affiliates.status(user.id);
  }

  @ApiBearerAuth()
  @Post('me/affiliate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rejoindre le programme ({ acceptTerms: true }) ; sans effet si déjà membre' })
  join(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<AffiliateStatusDto> {
    parse(AffiliateJoinSchema, body ?? {});
    return this.affiliates.join(user.id);
  }

  @ApiBearerAuth()
  @Post('me/affiliate/connect')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Formulaire Stripe des coordonnées de versement, ou espace Stripe une fois prêt ; 503 si le paiement est fermé' })
  connect(@CurrentUser() user: AuthenticatedUser): Promise<RedirectDto> {
    return this.affiliates.connectOnboarding(user.id);
  }

  @ApiBearerAuth()
  @Post('me/referral')
  @RateLimit(LIMITS.referral)
  @HttpCode(204)
  @ApiOperation({ summary: 'Accepter une invitation ({ code }) ; 409 avec la raison si elle ne s’applique pas' })
  claim(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<void> {
    return this.affiliates.claim(user.id, parse(ReferralClaimSchema, body ?? {}).code);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Get('admin/affiliates')
  @ApiOperation({ summary: 'Affiliés, filleuls et soldes (administrateurs)' })
  list(): Promise<AdminAffiliateDto[]> {
    return this.affiliates.list();
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Get('admin/affiliates/:id/commissions')
  @ApiOperation({ summary: 'Commissions d’un affilié (administrateurs)' })
  commissions(@Param('id', ParseUUIDPipe) id: string): Promise<AdminAffiliateCommissionDto[]> {
    return this.affiliates.adminCommissions(id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Patch('admin/affiliates/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Suspendre, réactiver un affilié ou changer sa commission (administrateurs) ; journalisé' })
  update(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<void> {
    return this.affiliates.update(id, parse(AdminAffiliateUpdateSchema, body ?? {}), user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('admin/affiliates/:id/payouts')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Verser le solde versable (virement Stripe Connect) ; reprend un versement resté en cours ; journalisé' })
  payout(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<{ amountCents: number }> {
    return this.affiliates.payout(id, user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('admin/affiliate-commissions/:id/void')
  @HttpCode(204)
  @ApiOperation({ summary: 'Annuler une commission pas encore versée (remboursement, fraude), avec un motif ; journalisé' })
  voidCommission(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<void> {
    return this.affiliates.voidCommission(id, parse(VoidCommissionSchema, body ?? {}).reason, user.id);
  }
}
