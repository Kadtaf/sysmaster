import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DomainVerifier } from '../src/modules/organization/application/domain-verifier';
import { createTestApp, newIdentity } from './helpers/test-app';

/**
 * Domaines vérifiés et SSO par organisation (docs/08 « Licences d'organisation ») : preuve DNS,
 * adhésion par le domaine, découverte du fournisseur avant connexion, SSO obligatoire.
 */
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

/** DNS simulé : enregistrements TXT publiés par nom. */
class FakeDns extends DomainVerifier {
  readonly records = new Map<string, string[][]>();
  async txt(name: string) {
    return this.records.get(name) ?? [];
  }
}

describeDb('Organisations : domaines vérifiés et SSO (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  const dns = new FakeDns();

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp((b) => b.overrideProvider(DomainVerifier).useValue(dns)));
  });
  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
  const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;

  /** Une personne à une adresse donnée, connectée ou non par un fournisseur externe. */
  async function person(o: { email?: string; roles?: string[]; idp?: string } = {}) {
    const identity = { ...newIdentity(), ...(o.email ? { email: o.email } : {}), ...(o.idp ? { identity_provider: o.idp } : {}) };
    const jwt = await tokenFor(identity, o.roles ?? ['learner']);
    return { jwt, email: identity.email, identity };
  }

  /** Licence ouverte par un admin, acceptée par son propriétaire. */
  async function licence(seats: number) {
    const admin = await person({ roles: ['learner', 'admin'] });
    const owner = await person();
    const slug = `dom-${randomUUID().slice(0, 8)}`;
    const res = await http().post('/api/v1/admin/organizations').auth(admin.jwt, { type: 'bearer' })
      .send({ name: `Lycée ${slug}`, slug, kind: 'school', seats, licenceEndsAt: inDays(365), ownerEmail: owner.email }).expect(201);
    await http().post('/api/v1/organizations/invitations/accept').auth(owner.jwt, { type: 'bearer' })
      .send({ token: tokenOf(res.body.ownerInvitation.link) }).expect(200);
    return { id: res.body.organization.id as string, admin, owner };
  }

  const domainName = () => `lycee-${randomUUID().slice(0, 8)}.test`;

  it('déclarer, prouver par le DNS, puis laisser rejoindre les adresses vérifiées du domaine', async () => {
    const org = await licence(2);
    const domain = domainName();
    const base = `/api/v1/organizations/${org.id}/domains`;

    // Les messageries ouvertes à tous et les domaines mal formés sont refusés.
    await http().post(base).auth(org.owner.jwt, { type: 'bearer' }).send({ domain: 'gmail.com' }).expect(400);
    await http().post(base).auth(org.owner.jwt, { type: 'bearer' }).send({ domain: 'pas un domaine' }).expect(400);
    // Un simple membre ou un inconnu ne déclare rien.
    const outsider = await person();
    await http().post(base).auth(outsider.jwt, { type: 'bearer' }).send({ domain }).expect(404);

    const added = await http().post(base).auth(org.owner.jwt, { type: 'bearer' }).send({ domain: `@${domain.toUpperCase()}` }).expect(201);
    expect(added.body).toMatchObject({ domain, verifiedAt: null, autoJoin: false, txtName: `_sysmaster-verification.${domain}` });
    await http().post(base).auth(org.owner.jwt, { type: 'bearer' }).send({ domain }).expect(409);

    // Tant que le TXT n'est pas publié, le domaine reste non vérifié et personne ne le rejoint.
    const student = await person({ email: `eleve-${randomUUID().slice(0, 6)}@${domain}` });
    const notYet = await http().post(`${base}/${added.body.id}/verify`).auth(org.owner.jwt, { type: 'bearer' }).expect(200);
    expect(notYet.body.verifiedAt).toBeNull();
    expect(notYet.body.lastCheckedAt).not.toBeNull();
    expect((await http().get('/api/v1/organizations/joinable').auth(student.jwt, { type: 'bearer' }).expect(200)).body).toEqual([]);

    dns.records.set(added.body.txtName, [['v=spf1 -all'], [added.body.txtValue]]);
    const verified = await http().post(`${base}/${added.body.id}/verify`).auth(org.owner.jwt, { type: 'bearer' }).expect(200);
    expect(verified.body.verifiedAt).not.toBeNull();

    // Vérifié mais adhésion libre fermée : seules les invitations (ou le SSO) font entrer.
    expect((await http().get('/api/v1/organizations/joinable').auth(student.jwt, { type: 'bearer' }).expect(200)).body).toEqual([]);
    await http().post(`/api/v1/organizations/${org.id}/join`).auth(student.jwt, { type: 'bearer' }).expect(409);

    await http().patch(`${base}/${added.body.id}`).auth(org.owner.jwt, { type: 'bearer' }).send({ autoJoin: true }).expect(200);
    const joinable = await http().get('/api/v1/organizations/joinable').auth(student.jwt, { type: 'bearer' }).expect(200);
    expect(joinable.body).toEqual([expect.objectContaining({ id: org.id, domain, via: 'domain', seatAvailable: true })]);
    // Une autre adresse n'y voit rien, et ne peut pas forcer l'entrée.
    expect((await http().get('/api/v1/organizations/joinable').auth(outsider.jwt, { type: 'bearer' }).expect(200)).body).toEqual([]);
    await http().post(`/api/v1/organizations/${org.id}/join`).auth(outsider.jwt, { type: 'bearer' }).expect(404);

    await http().post(`/api/v1/organizations/${org.id}/join`).auth(student.jwt, { type: 'bearer' }).expect(200);
    await http().post(`/api/v1/organizations/${org.id}/join`).auth(student.jwt, { type: 'bearer' }).expect(409);
    const detail = await http().get(`/api/v1/organizations/${org.id}`).auth(org.owner.jwt, { type: 'bearer' }).expect(200);
    expect(detail.body.members.map((m: { email: string }) => m.email)).toContain(student.email);
    expect(detail.body.domains).toHaveLength(1);

    // 2 sièges pris : le suivant voit l'organisation mais ne peut pas entrer.
    const late = await person({ email: `retard-${randomUUID().slice(0, 6)}@${domain}` });
    const full = await http().get('/api/v1/organizations/joinable').auth(late.jwt, { type: 'bearer' }).expect(200);
    expect(full.body[0].seatAvailable).toBe(false);
    await http().post(`/api/v1/organizations/${org.id}/join`).auth(late.jwt, { type: 'bearer' }).expect(409);

    // Un domaine vérifié n'appartient qu'à une organisation.
    const other = await licence(5);
    const claim = await http().post(`/api/v1/organizations/${other.id}/domains`).auth(other.owner.jwt, { type: 'bearer' }).send({ domain }).expect(409);
    expect(claim.body.message).toMatch(/autre organisation/);

    // Un membre ordinaire ne voit pas les domaines ; retirer le domaine garde les membres.
    const asMember = await http().get(`/api/v1/organizations/${org.id}`).auth(student.jwt, { type: 'bearer' }).expect(200);
    expect(asMember.body.domains).toEqual([]);
    await http().delete(`${base}/${added.body.id}`).auth(org.owner.jwt, { type: 'bearer' }).expect(204);
    const after = await http().get(`/api/v1/organizations/${org.id}`).auth(org.owner.jwt, { type: 'bearer' }).expect(200);
    expect(after.body.members.map((m: { email: string }) => m.email)).toContain(student.email);
  });

  it('SSO de l’organisation : découverte, adhésion à la connexion, puis connexion obligatoire', async () => {
    const org = await licence(10);
    const domain = domainName();
    const alias = `sso-${randomUUID().slice(0, 8)}`;
    const added = await http().post(`/api/v1/organizations/${org.id}/domains`).auth(org.owner.jwt, { type: 'bearer' }).send({ domain }).expect(201);
    dns.records.set(added.body.txtName, [[added.body.txtValue]]);
    await http().post(`/api/v1/organizations/${org.id}/domains/${added.body.id}/verify`).auth(org.owner.jwt, { type: 'bearer' }).expect(200);

    // Seul un administrateur SysMaster rattache un fournisseur ; l'obligation exige un fournisseur.
    await http().patch(`/api/v1/admin/organizations/${org.id}`).auth(org.owner.jwt, { type: 'bearer' }).send({ ssoIdpAlias: alias }).expect(403);
    await http().patch(`/api/v1/admin/organizations/${org.id}`).auth(org.admin.jwt, { type: 'bearer' }).send({ ssoEnforced: true }).expect(409);
    const set = await http().patch(`/api/v1/admin/organizations/${org.id}`).auth(org.admin.jwt, { type: 'bearer' }).send({ ssoIdpAlias: alias }).expect(200);
    expect(set.body).toMatchObject({ sso: { idpAlias: alias, enforced: false }, domains: [domain] });

    // Page de connexion : l'adresse désigne le fournisseur ; une autre adresse, personne.
    const found = await http().post('/api/v1/auth/sso/discover').send({ email: `Prof@${domain.toUpperCase()}` }).expect(200);
    expect(found.body).toEqual({ idpHint: alias, organization: expect.stringContaining('Lycée') });
    expect((await http().post('/api/v1/auth/sso/discover').send({ email: 'x@ailleurs.test' }).expect(200)).body).toEqual({ idpHint: null, organization: null });

    // Connecté par le SSO de l'organisation : on rejoint même sans adhésion libre.
    const teacher = await person({ email: `prof-${randomUUID().slice(0, 6)}@${domain}`, idp: alias });
    const joinable = await http().get('/api/v1/organizations/joinable').auth(teacher.jwt, { type: 'bearer' }).expect(200);
    expect(joinable.body).toEqual([expect.objectContaining({ id: org.id, via: 'sso' })]);
    await http().post(`/api/v1/organizations/${org.id}/join`).auth(teacher.jwt, { type: 'bearer' }).expect(200);
    // Par mot de passe (sans fournisseur), la même adresse ne rejoint pas.
    const byPassword = await person({ email: `autre-${randomUUID().slice(0, 6)}@${domain}` });
    expect((await http().get('/api/v1/organizations/joinable').auth(byPassword.jwt, { type: 'bearer' }).expect(200)).body).toEqual([]);

    // SSO obligatoire : la session par mot de passe n'ouvre plus rien, les pages publiques restent lisibles.
    await http().patch(`/api/v1/admin/organizations/${org.id}`).auth(org.admin.jwt, { type: 'bearer' }).send({ ssoEnforced: true }).expect(200);
    const refused = await http().get('/api/v1/me').auth(byPassword.jwt, { type: 'bearer' }).expect(403);
    expect(refused.body).toMatchObject({ code: 'sso_required', idpHint: alias });
    await http().post('/api/v1/auth/sso/discover').auth(byPassword.jwt, { type: 'bearer' }).send({ email: byPassword.email }).expect(200);
    await http().get('/api/v1/me').auth(teacher.jwt, { type: 'bearer' }).expect(200);
    // Les adresses hors du domaine ne sont pas concernées.
    const outsider = await person();
    await http().get('/api/v1/me').auth(outsider.jwt, { type: 'bearer' }).expect(200);

    // Retirer le fournisseur retire l'obligation.
    const off = await http().patch(`/api/v1/admin/organizations/${org.id}`).auth(org.admin.jwt, { type: 'bearer' }).send({ ssoIdpAlias: null }).expect(200);
    expect(off.body.sso).toEqual({ idpAlias: null, enforced: false });
    await http().get('/api/v1/me').auth(byPassword.jwt, { type: 'bearer' }).expect(200);
  });
});
