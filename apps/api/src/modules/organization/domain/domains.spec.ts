import { AddOrganizationDomainSchema } from '@sysmaster/contracts';
import { domainJoinBlocker, emailDomain, isPublicMailDomain, recordMatches, verificationRecord } from './domains';
import { ssoViolation } from '../../iam/domain/identity';

describe('Domaines vérifiés', () => {
  it('normalise et refuse les domaines mal formés', () => {
    expect(AddOrganizationDomainSchema.parse({ domain: ' @Ecole.FR. ' }).domain).toBe('ecole.fr');
    expect(AddOrganizationDomainSchema.parse({ domain: 'mail.univ-lyon.fr' }).domain).toBe('mail.univ-lyon.fr');
    for (const bad of ['ecole', 'http://ecole.fr', 'ecole..fr', '-ecole.fr', 'a@b.fr', 'ecole.f']) {
      expect(AddOrganizationDomainSchema.safeParse({ domain: bad }).success).toBe(false);
    }
  });

  it('écarte les messageries ouvertes à tous', () => {
    expect(isPublicMailDomain('gmail.com')).toBe(true);
    expect(isPublicMailDomain('Orange.fr')).toBe(true);
    expect(isPublicMailDomain('ecole.fr')).toBe(false);
  });

  it('lit le domaine d’une adresse', () => {
    expect(emailDomain('Jean.Dupont@Ecole.fr')).toBe('ecole.fr');
    expect(emailDomain('pas-une-adresse')).toBeNull();
    expect(emailDomain('x@')).toBeNull();
  });

  it('reconnaît l’enregistrement TXT, même découpé en morceaux', () => {
    const { txtName, txtValue } = verificationRecord('ecole.fr', 'abc123');
    expect(txtName).toBe('_sysmaster-verification.ecole.fr');
    expect(txtValue).toBe('sysmaster-verification=abc123');
    expect(recordMatches([['v=spf1 -all'], ['sysmaster-verification=', 'abc123']], txtValue)).toBe(true);
    expect(recordMatches([['sysmaster-verification=autre']], txtValue)).toBe(false);
    expect(recordMatches([], txtValue)).toBe(false);
  });

  it('ne laisse rejoindre que les adresses vérifiées, si l’organisation le permet et a un siège', () => {
    const ok = { emailVerified: true, viaSso: false, autoJoin: true, licenceActive: true, alreadyMember: false, seatsLeft: 1 };
    expect(domainJoinBlocker(ok)).toBeNull();
    expect(domainJoinBlocker({ ...ok, emailVerified: false })).toMatch(/pas vérifiée/);
    expect(domainJoinBlocker({ ...ok, autoJoin: false })).toMatch(/invitations/);
    expect(domainJoinBlocker({ ...ok, autoJoin: false, viaSso: true })).toBeNull();
    expect(domainJoinBlocker({ ...ok, licenceActive: false })).toMatch(/licence/);
    expect(domainJoinBlocker({ ...ok, seatsLeft: 0 })).toMatch(/siège/);
    expect(domainJoinBlocker({ ...ok, alreadyMember: true })).toMatch(/déjà membre/);
  });

  it('SSO obligatoire : seule une session ouverte par le fournisseur de l’organisation passe', () => {
    const policy = { idpAlias: 'ecole-fr', enforced: true };
    expect(ssoViolation(null, null)).toBe(false);
    expect(ssoViolation({ ...policy, enforced: false }, null)).toBe(false);
    expect(ssoViolation(policy, 'ecole-fr')).toBe(false);
    expect(ssoViolation(policy, null)).toBe(true);
    expect(ssoViolation(policy, 'google')).toBe(true);
  });
});
