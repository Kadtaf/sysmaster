import { BadRequestException, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Body, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CheckoutSchema, COUPON_USES, PlanLimitsSchema, CouponCreateSchema, CouponUpdateSchema,
  type AdminCouponDto, type BillingCatalogDto, type BillingStatusDto, type CouponCheckDto, type CouponUse, type RedirectDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Public, Roles } from '../../iam/interface/auth.decorators';
import { BillingService } from '../application/billing.service';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';

@ApiTags('billing')
@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Public()
  @Get('billing/plans')
  @ApiOperation({ summary: 'Offres et prix ; enabled=false tant que le paiement n’est pas configuré' })
  plans(): Promise<BillingCatalogDto> {
    return this.billing.catalog();
  }

  @ApiBearerAuth()
  @Get('me/billing')
  @ApiOperation({ summary: 'Mon offre, mon abonnement, mes factures' })
  status(@CurrentUser() user: AuthenticatedUser): Promise<BillingStatusDto> {
    return this.billing.status(user.id);
  }

  @ApiBearerAuth()
  @Post('me/billing/checkout')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Page de paiement Stripe pour { plan: premium | pro } ; 409 si un abonnement existe déjà, 503 si le paiement est fermé' })
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<RedirectDto> {
    return this.billing.checkout(user.id, parse(CheckoutSchema, body ?? {}));
  }

  @ApiBearerAuth()
  @Post('me/billing/portal')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Portail Stripe : changer de carte ou d’offre, résilier, télécharger les factures' })
  portal(@CurrentUser() user: AuthenticatedUser): Promise<RedirectDto> {
    return this.billing.portal(user.id);
  }

  @ApiBearerAuth()
  @Get('me/billing/coupons/:code')
  @RateLimit(LIMITS.couponCheck)
  @ApiOperation({ summary: 'Vérifier un code promo pour ?for=subscription|exam ; 409 avec la raison s’il ne s’applique pas' })
  checkCoupon(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string, @Query('for') use: string): Promise<CouponCheckDto> {
    if (!(COUPON_USES as readonly string[]).includes(use)) throw new BadRequestException('Précisez for=subscription ou for=exam.');
    return this.billing.checkCoupon(user.id, code, use as CouponUse);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Patch('admin/billing/plans/:code/limits')
  @HttpCode(204)
  @ApiOperation({ summary: 'Régler les plafonds d’une offre (questions IA/jour, diagnostics/mois, heures et catégories de labs) ; journalisé' })
  planLimits(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string, @Body() body: unknown): Promise<void> {
    return this.billing.setPlanLimits(code, parse(PlanLimitsSchema, body ?? {}), user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Get('admin/coupons')
  @ApiOperation({ summary: 'Codes promo et nombre d’utilisations (administrateurs)' })
  coupons(): Promise<AdminCouponDto[]> {
    return this.billing.coupons();
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('admin/coupons')
  @ApiOperation({ summary: 'Créer un code promo (administrateurs) ; 409 si le code existe déjà' })
  createCoupon(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<AdminCouponDto> {
    return this.billing.createCoupon(parse(CouponCreateSchema, body), user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Patch('admin/coupons/:id')
  @ApiOperation({ summary: 'Désactiver un code promo, changer sa fin ou son plafond (administrateurs)' })
  updateCoupon(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<AdminCouponDto> {
    return this.billing.updateCoupon(id, parse(CouponUpdateSchema, body), user.id);
  }

  /** Appelé par Stripe seulement : la signature (Stripe-Signature) authentifie l'appel, pas un jeton. */
  @Public()
  @Post('billing/webhook')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  webhook(@Req() req: { rawBody?: Buffer }, @Headers('stripe-signature') signature?: string) {
    return this.billing.webhook(req.rawBody, signature);
  }
}
