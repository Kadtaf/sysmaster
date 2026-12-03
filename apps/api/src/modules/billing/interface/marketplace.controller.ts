import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminSellerUpdateSchema, CourseGiftSchema, CoursePurchaseSchema, ListingReviewSchema, ListingSchema, SellerJoinSchema,
  type AdminProductDto, type AdminSellerDto, type MarketplaceItemDto, type MarketplaceProgramDto, type RedirectDto, type SalesReportRowDto,
  type SellerStatusDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Public, Roles } from '../../iam/interface/auth.decorators';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';
import { MarketplaceService } from '../application/marketplace.service';

@ApiTags('marketplace')
@Controller()
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Public()
  @Get('marketplace')
  @ApiOperation({ summary: 'Cours, labs et packs d’exercices en vente sur la marketplace' })
  catalog(): Promise<MarketplaceItemDto[]> {
    return this.marketplace.catalog();
  }

  @Public()
  @Get('marketplace/program')
  @ApiOperation({ summary: 'Règles de vente (part du vendeur, délai, minimum de versement, prix)' })
  program(): MarketplaceProgramDto {
    return this.marketplace.program();
  }

  @ApiBearerAuth()
  @Post('marketplace/products/:id/checkout')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Acheter un cours ou un lab ({ withdrawalWaiver: true }) : page de paiement Stripe ; 503 si le paiement est fermé' })
  purchase(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: unknown): Promise<RedirectDto> {
    return this.marketplace.purchase(user.id, id, parse(CoursePurchaseSchema, body ?? {}).withdrawalWaiver);
  }

  @ApiBearerAuth()
  @Get('me/seller')
  @ApiOperation({ summary: 'Mon espace vendeur : cours et labs vendables, ventes, gains, versements' })
  status(@CurrentUser() user: AuthenticatedUser): Promise<SellerStatusDto> {
    return this.marketplace.status(user.id);
  }

  @ApiBearerAuth()
  @Roles('author', 'admin')
  @Post('me/seller')
  @HttpCode(200)
  @ApiOperation({ summary: 'Accepter les conditions de vente ({ acceptTerms: true }) ; réservé aux auteurs' })
  join(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<SellerStatusDto> {
    parse(SellerJoinSchema, body ?? {});
    return this.marketplace.join(user.id);
  }

  @ApiBearerAuth()
  @Roles('author', 'admin')
  @Post('me/seller/listings')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mettre un de mes cours, labs ou packs d’exercices en vente, ou changer son prix ({ courseId | labId | quizId, priceCents }) ; validation par un administrateur' })
  saveListing(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<SellerStatusDto> {
    const { courseId, labId, quizId, priceCents } = parse(ListingSchema, body ?? {});
    if (labId) return this.marketplace.saveListing(user.id, 'lab', labId, priceCents);
    if (quizId) return this.marketplace.saveListing(user.id, 'quiz', quizId, priceCents);
    return this.marketplace.saveListing(user.id, 'course', courseId!, priceCents);
  }

  @ApiBearerAuth()
  @Post('me/seller/listings/:id/retire')
  @HttpCode(200)
  @ApiOperation({ summary: 'Retirer mon cours ou mon lab de la vente (les acheteurs gardent l’accès)' })
  retire(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<SellerStatusDto> {
    return this.marketplace.retire(user.id, id);
  }

  @ApiBearerAuth()
  @Post('me/seller/connect')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Formulaire Stripe des coordonnées de versement, ou espace Stripe une fois prêt ; 503 si le paiement est fermé' })
  connect(@CurrentUser() user: AuthenticatedUser): Promise<RedirectDto> {
    return this.marketplace.connect(user.id);
  }

  // --- Administration ---------------------------------------------------------------

  @ApiBearerAuth()
  @Roles('admin')
  @Get('admin/marketplace/products')
  @ApiOperation({ summary: 'Mises en vente, à valider en premier (administrateurs)' })
  products(): Promise<AdminProductDto[]> {
    return this.marketplace.adminProducts();
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('admin/marketplace/products/:id/review')
  @HttpCode(204)
  @ApiOperation({ summary: 'Publier, refuser (motif) ou retirer une mise en vente ; journalisé' })
  review(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<void> {
    const { decision, note } = parse(ListingReviewSchema, body ?? {});
    return this.marketplace.review(id, decision, note ?? null, user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('admin/marketplace/products/:id/gifts')
  @HttpCode(204)
  @ApiOperation({ summary: 'Offrir l’accès à un cours ou un lab à un compte ({ email }) ; journalisé' })
  gift(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<void> {
    return this.marketplace.gift(id, parse(CourseGiftSchema, body ?? {}).email, user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Get('admin/marketplace/sellers')
  @ApiOperation({ summary: 'Vendeurs, ventes et soldes (administrateurs)' })
  sellers(): Promise<AdminSellerDto[]> {
    return this.marketplace.sellers();
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Patch('admin/marketplace/sellers/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Suspendre, réactiver un vendeur ou changer sa part ; journalisé' })
  updateSeller(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<void> {
    return this.marketplace.updateSeller(id, parse(AdminSellerUpdateSchema, body ?? {}), user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('admin/marketplace/sellers/:id/payouts')
  @RateLimit(LIMITS.billing)
  @HttpCode(200)
  @ApiOperation({ summary: 'Verser au vendeur ses gains versables (virement Stripe Connect) ; journalisé' })
  payout(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<{ amountCents: number }> {
    return this.marketplace.payout(id, user.id);
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Get('admin/marketplace/sales-report')
  @ApiOperation({ summary: 'Ventes d’une année par vendeur, pour la déclaration DAC7 (?year=2026)' })
  report(@Query('year', ParseIntPipe) year: number): Promise<SalesReportRowDto[]> {
    return this.marketplace.salesReport(Math.min(Math.max(year, 2020), 2100));
  }
}
