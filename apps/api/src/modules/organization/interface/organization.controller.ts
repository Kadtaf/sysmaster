import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AcceptInvitationSchema, AddOrganizationDomainSchema, BuySeatsSchema, SsoDiscoverSchema, UpdateOrganizationDomainSchema, ChangeMemberRoleSchema, CreateOrganizationSchema, ExtendLicenceSchema, InviteMembersSchema, SeatPriceSchema,
  UpdateOrganizationSchema,
} from '@sysmaster/contracts';
import type { JoinableOrganizationDto, LicenceOfferDto, OrganizationDomainDto, RedirectDto, SsoDiscoverDto } from '@sysmaster/contracts';
import type { AdminOrganizationDto, InvitationPreviewDto, OrganizationDetailDto, OrganizationProgressDto, OrganizationSummaryDto } from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, Public, Roles } from '../../iam/interface/auth.decorators';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';
import { OrganizationService } from '../application/organization.service';

@ApiTags('organisations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationController {
  constructor(private readonly orgs: OrganizationService) {}

  @Get('mine')
  @ApiOperation({ summary: 'Mes organisations et mon rôle dans chacune' })
  mine(@CurrentUser() user: AuthenticatedUser): Promise<OrganizationSummaryDto[]> {
    return this.orgs.mine(user);
  }

  @Get('joinable')
  @ApiOperation({ summary: 'Organisations que je peux rejoindre par le domaine de mon adresse vérifiée (ou par leur SSO)' })
  joinable(@CurrentUser() user: AuthenticatedUser): Promise<JoinableOrganizationDto[]> {
    return this.orgs.joinable(user);
  }

  @Post('purchase')
  @HttpCode(200)
  @RateLimit(LIMITS.billing)
  @ApiOperation({ summary: 'Acheter une licence en ligne (nouvelle organisation, 12 mois) ; 409 si ce type se vend sur devis, 503 si le paiement est fermé' })
  buy(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<RedirectDto> {
    return this.orgs.buySeats(user, parse(BuySeatsSchema, body ?? {}));
  }

  // Jeton dans le corps, jamais dans l'adresse : il ne doit pas finir dans les journaux.
  @Public()
  @Post('invitations/preview')
  @HttpCode(200)
  @RateLimit(LIMITS.organizationInvitation)
  @ApiOperation({ summary: 'Ce que propose une invitation (organisation, rôle, adresse masquée)' })
  preview(@Body() body: unknown): Promise<InvitationPreviewDto> {
    return this.orgs.preview(parse(AcceptInvitationSchema, body ?? {}).token);
  }

  @Post('invitations/accept')
  @HttpCode(200)
  @RateLimit(LIMITS.organizationInvitation)
  @ApiOperation({ summary: 'Accepter une invitation (avec le compte de l’adresse invitée)' })
  accept(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<{ organizationId: string }> {
    return this.orgs.accept(parse(AcceptInvitationSchema, body ?? {}).token, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Une organisation : sièges, licence, membres (et invitations pour les gestionnaires)' })
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrganizationDetailDto> {
    return this.orgs.detail(id, user);
  }

  @Post(':id/invitations')
  @RateLimit(LIMITS.organizationInvite)
  @ApiOperation({ summary: 'Inviter des adresses (gestionnaires) ; une invitation réserve un siège' })
  invite(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.orgs.invite(id, user, parse(InviteMembersSchema, body ?? {}));
  }

  @Delete(':id/invitations/:invitationId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Annuler une invitation en attente (libère le siège)' })
  revoke(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Param('invitationId', ParseUUIDPipe) invitationId: string) {
    return this.orgs.revokeInvitation(id, invitationId, user);
  }

  @Patch(':id/members/:userId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Changer le rôle d’un membre (gestionnaires)' })
  changeRole(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) memberId: string, @Body() body: unknown) {
    return this.orgs.changeRole(id, memberId, parse(ChangeMemberRoleSchema, body ?? {}).role, user);
  }

  @Delete(':id/members/:userId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Retirer un membre (gestionnaires) ou quitter l’organisation (soi-même)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) memberId: string) {
    return this.orgs.removeMember(id, memberId, user);
  }

  @Post(':id/join')
  @HttpCode(200)
  @RateLimit(LIMITS.organizationInvitation)
  @ApiOperation({ summary: 'Rejoindre par le domaine de mon adresse vérifiée : un siège, rôle membre' })
  join(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<{ organizationId: string }> {
    return this.orgs.join(id, user);
  }

  @Post(':id/domains')
  @RateLimit(LIMITS.organizationDomain)
  @ApiOperation({ summary: 'Déclarer un domaine de messagerie (gestionnaires) ; à prouver par un enregistrement DNS TXT' })
  addDomain(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<OrganizationDomainDto> {
    return this.orgs.addDomain(id, user, parse(AddOrganizationDomainSchema, body ?? {}).domain);
  }

  @Post(':id/domains/:domainId/verify')
  @HttpCode(200)
  @RateLimit(LIMITS.organizationDomain)
  @ApiOperation({ summary: 'Chercher l’enregistrement DNS TXT du domaine (gestionnaires)' })
  verifyDomain(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Param('domainId', ParseUUIDPipe) domainId: string): Promise<OrganizationDomainDto> {
    return this.orgs.verifyDomain(id, domainId, user);
  }

  @Patch(':id/domains/:domainId')
  @ApiOperation({ summary: 'Autoriser ou non l’adhésion libre des adresses vérifiées du domaine (gestionnaires)' })
  updateDomain(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Param('domainId', ParseUUIDPipe) domainId: string, @Body() body: unknown): Promise<OrganizationDomainDto> {
    return this.orgs.setAutoJoin(id, domainId, user, parse(UpdateOrganizationDomainSchema, body ?? {}).autoJoin);
  }

  @Delete(':id/domains/:domainId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Retirer un domaine (gestionnaires) ; les membres restent' })
  removeDomain(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Param('domainId', ParseUUIDPipe) domainId: string): Promise<void> {
    return this.orgs.removeDomain(id, domainId, user);
  }

  @Get(':id/licence-offer')
  @ApiOperation({ summary: 'Renouvellement et ajout de sièges possibles, avec les prix (gestionnaires)' })
  licenceOffer(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<LicenceOfferDto> {
    return this.orgs.licenceOffer(id, user);
  }

  @Post(':id/purchase')
  @HttpCode(200)
  @RateLimit(LIMITS.billing)
  @ApiOperation({ summary: 'Renouveler la licence (12 mois) ou ajouter des sièges au prorata (gestionnaires)' })
  extend(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<RedirectDto> {
    return this.orgs.extendLicence(id, user, parse(ExtendLicenceSchema, body ?? {}));
  }

  @Get(':id/progress')
  @ApiOperation({ summary: 'Progression des membres (gestionnaires et formateurs) : jamais les conversations IA' })
  progress(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrganizationProgressDto> {
    return this.orgs.progress(id, user);
  }

  @Get(':id/progress.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  @Header('content-disposition', 'attachment; filename="progression.csv"')
  @Header('cache-control', 'no-store')
  @ApiOperation({ summary: 'Progression des membres en CSV (séparateur « ; »)' })
  progressCsv(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<string> {
    return this.orgs.progressCsv(id, user);
  }
}

@ApiTags('organisations')
@ApiBearerAuth()
@Controller('admin/organizations')
@Roles('admin')
export class AdminOrganizationController {
  constructor(private readonly orgs: OrganizationService) {}

  @Get()
  @ApiOperation({ summary: 'Toutes les organisations et leurs licences (admin)' })
  list(): Promise<AdminOrganizationDto[]> {
    return this.orgs.adminList();
  }

  @Post()
  @ApiOperation({ summary: 'Ouvrir une licence après devis : organisation, sièges, période, invitation du propriétaire (admin)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.orgs.create(parse(CreateOrganizationSchema, body ?? {}), user);
  }

  @Patch('seat-prices/:plan')
  @HttpCode(204)
  @ApiOperation({ summary: 'Prix en ligne d’un siège pour un an (centimes TTC), ou null pour revenir au devis seul (admin)' })
  seatPrice(@CurrentUser() user: AuthenticatedUser, @Param('plan') plan: string, @Body() body: unknown): Promise<void> {
    return this.orgs.setSeatPrice(plan, parse(SeatPriceSchema, body ?? {}).priceCents, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Changer le nom, les sièges ou la fin de licence (admin)' })
  update(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown): Promise<AdminOrganizationDto> {
    return this.orgs.update(id, parse(UpdateOrganizationSchema, body ?? {}), user);
  }
}

/** Connexion par le fournisseur d'identité d'une organisation (page /connexion). */
@ApiTags('organisations')
@Controller('auth/sso')
export class SsoController {
  constructor(private readonly orgs: OrganizationService) {}

  @Public()
  @Post('discover')
  @HttpCode(200)
  @RateLimit(LIMITS.ssoDiscover)
  @ApiOperation({ summary: 'Fournisseur d’identité de l’organisation d’une adresse (kc_idp_hint), ou null' })
  discover(@Body() body: unknown): Promise<SsoDiscoverDto> {
    return this.orgs.ssoDiscover(parse(SsoDiscoverSchema, body ?? {}).email);
  }
}
