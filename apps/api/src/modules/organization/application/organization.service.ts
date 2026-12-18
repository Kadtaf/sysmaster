import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type {
  AdminOrganizationDto, BuySeatsInput, JoinableOrganizationDto, OrganizationDomainDto, SsoDiscoverDto, CreateOrganizationInput, ExtendLicenceInput, LicenceOfferDto, RedirectDto, InvitationPreviewDto, InviteMembersInput, OrganizationDetailDto, OrganizationInvitationDto,
  OrganizationProgressDto, OrganizationRole, OrganizationSummaryDto, UpdateOrganizationInput,
} from '@sysmaster/contracts';
import { BillingService } from '../../billing/application/billing.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { Mailer } from '../../notification/infrastructure/mailer';
import { webUrl } from '../../../shared/web/web-url';
import { SsoPolicies } from '../../iam/infrastructure/sso-policies';
import { emailDomain, isPublicMailDomain, recordMatches, verificationRecord } from '../domain/domains';
import { canManage, canViewProgress, hashInvitationToken, toCsv } from '../domain/organization';
import { DomainLookupError, DomainVerifier } from './domain-verifier';
import { renderInvitationEmail } from '../domain/invitation-email';
import { CreatedInvitation, PgOrganizationRepository } from '../infrastructure/pg-organization.repository';

export const invitationLink = (token: string) => `${webUrl()}/organisation/invitation?token=${encodeURIComponent(token)}`;

/**
 * Licences par siège (docs/03 §2.11) : un administrateur SysMaster ouvre l'organisation après devis,
 * ses gestionnaires invitent et retirent des membres, formateurs et gestionnaires suivent la progression.
 */
@Injectable()
export class OrganizationService {
  private readonly logger = new Logger(OrganizationService.name);

  constructor(
    private readonly repo: PgOrganizationRepository,
    private readonly mailer: Mailer,
    private readonly billing: BillingService,
    private readonly dns: DomainVerifier,
    private readonly ssoPolicies: SsoPolicies,
  ) {}

  mine(user: AuthenticatedUser): Promise<OrganizationSummaryDto[]> {
    return this.repo.mine(user.id);
  }

  /** Rôle requis dans l'organisation ; 404 pour qui n'en est pas membre (l'organisation ne se devine pas). */
  private async require(orgId: string, user: AuthenticatedUser, allowed: (r: OrganizationRole) => boolean): Promise<OrganizationRole> {
    const role = await this.repo.role(orgId, user.id);
    if (!role) throw new NotFoundException();
    if (!allowed(role)) throw new ForbiddenException('Réservé aux gestionnaires de l’organisation.');
    return role;
  }

  async detail(orgId: string, user: AuthenticatedUser): Promise<OrganizationDetailDto> {
    const role = await this.require(orgId, user, () => true);
    return this.repo.detail(orgId, role);
  }

  async invite(orgId: string, user: AuthenticatedUser, input: InviteMembersInput): Promise<{ invitations: OrganizationInvitationDto[]; skipped: string[] }> {
    await this.require(orgId, user, canManage);
    const { created, skipped } = await this.repo.invite(orgId, input.emails, input.role, user.id, invitationLink);
    const organization = (await this.repo.organizationName(orgId)) ?? 'votre organisation';
    return { invitations: await this.sendAll(created, organization, user.displayName), skipped };
  }

  /** E-mails envoyés après l'enregistrement ; un envoi raté laisse le lien à transmettre soi-même. */
  private async sendAll(created: CreatedInvitation[], organization: string, inviter: string | null): Promise<OrganizationInvitationDto[]> {
    const out: OrganizationInvitationDto[] = [];
    for (const { token: _token, ...inv } of created) {
      let emailed = false;
      if (this.mailer.enabled) {
        try {
          await this.mailer.send({ to: inv.email, ...renderInvitationEmail({ organization, inviter, role: inv.role, link: inv.link, expiresAt: inv.expiresAt }) });
          emailed = true;
        } catch (err) {
          // Jamais l'adresse dans le journal.
          this.logger.warn(`Invitation ${inv.id} non envoyée : ${(err as Error).message}`);
        }
      }
      out.push({ ...inv, emailed });
    }
    return out;
  }

  async revokeInvitation(orgId: string, invitationId: string, user: AuthenticatedUser): Promise<void> {
    await this.require(orgId, user, canManage);
    await this.repo.revokeInvitation(orgId, invitationId, user.id);
  }

  async changeRole(orgId: string, memberId: string, role: OrganizationRole, user: AuthenticatedUser): Promise<void> {
    await this.require(orgId, user, canManage);
    if (memberId === user.id) throw new ForbiddenException('Vous ne pouvez pas changer votre propre rôle.');
    await this.repo.changeRole(orgId, memberId, role, user.id);
  }

  async removeMember(orgId: string, memberId: string, user: AuthenticatedUser): Promise<void> {
    await this.require(orgId, user, memberId === user.id ? () => true : canManage);
    await this.repo.removeMember(orgId, memberId, user.id);
  }

  // --- Licences achetées en ligne (Stripe) ---------------------------------------------------

  buySeats(user: AuthenticatedUser, input: BuySeatsInput): Promise<RedirectDto> {
    return this.billing.buySeats(user.id, input);
  }

  async licenceOffer(orgId: string, user: AuthenticatedUser): Promise<LicenceOfferDto> {
    await this.require(orgId, user, canManage);
    return this.billing.licenceOffer(orgId);
  }

  async extendLicence(orgId: string, user: AuthenticatedUser, input: ExtendLicenceInput): Promise<RedirectDto> {
    await this.require(orgId, user, canManage);
    return this.billing.extendLicence(user.id, orgId, input);
  }

  setSeatPrice(plan: string, priceCents: number | null, admin: AuthenticatedUser): Promise<void> {
    return this.billing.setSeatPrice(plan, priceCents, admin.id);
  }

  async progress(orgId: string, user: AuthenticatedUser): Promise<OrganizationProgressDto> {
    await this.require(orgId, user, canViewProgress);
    return { organizationId: orgId, generatedAt: new Date().toISOString(), members: await this.repo.progress(orgId) };
  }

  async progressCsv(orgId: string, user: AuthenticatedUser): Promise<string> {
    const { members } = await this.progress(orgId, user);
    return toCsv([
      ['Nom', 'Rôle', 'Niveau', 'XP', 'Leçons terminées', 'Labs résolus', 'Parcours', 'Certifications valides', 'Dernière activité'],
      ...members.map((m) => [
        m.displayName, m.role, m.level, m.totalXp, m.lessonsCompleted, m.labsSolved,
        m.paths.map((p) => `${p.title} (${p.completedAt ? 'terminé' : `${p.progressPct} %`})`).join(', '),
        m.certificates.map((c) => c.title).join(', '),
        m.lastActivity,
      ]),
    ]);
  }

  async preview(token: string): Promise<InvitationPreviewDto> {
    const p = await this.repo.preview(hashInvitationToken(token));
    if (!p) throw new NotFoundException('Invitation introuvable.');
    return p;
  }

  accept(token: string, user: AuthenticatedUser) {
    return this.repo.accept(hashInvitationToken(token), user);
  }

  // --- Domaines vérifiés et SSO -------------------------------------------------------------

  async addDomain(orgId: string, user: AuthenticatedUser, domain: string): Promise<OrganizationDomainDto> {
    await this.require(orgId, user, canManage);
    if (isPublicMailDomain(domain)) {
      throw new BadRequestException('Messagerie ouverte à tous : elle ne désigne pas votre structure. Déclarez le domaine de vos adresses professionnelles.');
    }
    return this.repo.addDomain(orgId, domain, user.id);
  }

  /** Cherche l'enregistrement TXT ; le domaine est vérifié s'il porte la valeur attendue. */
  async verifyDomain(orgId: string, domainId: string, user: AuthenticatedUser): Promise<OrganizationDomainDto> {
    await this.require(orgId, user, canManage);
    const d = await this.repo.domain(orgId, domainId);
    const { txtName, txtValue } = verificationRecord(d.domain, d.verification_token);
    let records: string[][];
    try {
      records = await this.dns.txt(txtName);
    } catch (err) {
      if (err instanceof DomainLookupError) throw new ServiceUnavailableException('Le DNS ne répond pas pour l’instant : réessayez dans quelques minutes.');
      throw err;
    }
    const proven = recordMatches(records, txtValue);
    const out = await this.repo.recordCheck(orgId, domainId, proven, user.id);
    if (proven) this.ssoPolicies.forget(d.domain);
    return out;
  }

  async setAutoJoin(orgId: string, domainId: string, user: AuthenticatedUser, autoJoin: boolean): Promise<OrganizationDomainDto> {
    await this.require(orgId, user, canManage);
    return this.repo.setAutoJoin(orgId, domainId, autoJoin, user.id);
  }

  async removeDomain(orgId: string, domainId: string, user: AuthenticatedUser): Promise<void> {
    await this.require(orgId, user, canManage);
    this.ssoPolicies.forget(await this.repo.removeDomain(orgId, domainId, user.id));
  }

  /** Organisations que la personne peut rejoindre par le domaine de son adresse. */
  joinable(user: AuthenticatedUser): Promise<JoinableOrganizationDto[]> {
    const domain = emailDomain(user.email);
    return domain ? this.repo.joinable(user, domain) : Promise.resolve([]);
  }

  join(orgId: string, user: AuthenticatedUser): Promise<{ organizationId: string }> {
    const domain = emailDomain(user.email);
    if (!domain) throw new NotFoundException();
    return this.repo.joinByDomain(orgId, user, domain);
  }

  /** Page de connexion : le fournisseur d'identité de l'organisation du domaine, s'il y en a un. */
  async ssoDiscover(email: string): Promise<SsoDiscoverDto> {
    const domain = emailDomain(email);
    const found = domain ? await this.repo.ssoForDomain(domain) : null;
    return { idpHint: found?.idpAlias ?? null, organization: found?.organization ?? null };
  }

  // --- Administration SysMaster -------------------------------------------------------------

  adminList(): Promise<AdminOrganizationDto[]> {
    return this.repo.adminList();
  }

  async create(input: CreateOrganizationInput, admin: AuthenticatedUser) {
    const { organization, invitation } = await this.repo.create(input, admin.id, invitationLink);
    const [sent] = await this.sendAll([invitation], organization.name, null);
    return { organization, ownerInvitation: sent };
  }

  async update(orgId: string, patch: UpdateOrganizationInput, admin: AuthenticatedUser) {
    const out = await this.repo.update(orgId, patch, admin.id);
    if (patch.ssoIdpAlias !== undefined || patch.ssoEnforced !== undefined) this.ssoPolicies.forget();
    return out;
  }
}
