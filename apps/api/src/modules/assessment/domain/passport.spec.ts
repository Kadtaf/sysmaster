import type { CertificateDto } from '@sysmaster/contracts';
import { isPassportToken, publicPassport } from './passport';

const cert = (over: Partial<CertificateDto> = {}, code = 'LINUX-ADMIN'): CertificateDto => ({
  serial: 'SM-2026-LINADM-AAAAAA', holderName: 'Alice Martin', holderNamePublic: true,
  certification: { code, title: code, level: 'intermediate', tier: 'professional', description: 'Linux' },
  evaluation: { passScore: 70, labs: [{ slug: 'l', title: 'Lab' }], labsSigned: true },
  framework: null, issuedAt: '2026-06-01T00:00:00.000Z', expiresAt: null, status: 'valid', revokedAt: null, revokeReason: null,
  signatureValid: true, signatureFormat: 'SM-CERT-v2', signatureKeyId: 'k', ...over,
});

describe('Passeport public', () => {
  it('écarte expiré, révoqué, mal signé et nom masqué', () => {
    const p = publicPassport([
      cert({ status: 'expired' }, 'A'), cert({ status: 'revoked' }, 'B'), cert({ signatureValid: false }, 'C'), cert({ holderNamePublic: false }, 'D'), cert({}, 'E'),
    ]);
    expect(p.certificates.map((c) => c.certification.code)).toEqual(['E']);
  });

  it('un seul certificat par certification, le plus récent, et les plus récents d’abord', () => {
    const p = publicPassport([
      cert({ serial: 'ANCIEN', issuedAt: '2025-01-01T00:00:00.000Z' }), cert({ serial: 'RECENT' }),
      cert({ serial: 'AUTRE', issuedAt: '2026-07-01T00:00:00.000Z', holderName: 'Alice Durand' }, 'NET-SPEC'),
    ]);
    expect(p.certificates.map((c) => c.serial)).toEqual(['AUTRE', 'RECENT']);
    expect(p.holderName).toBe('Alice Durand');
  });

  it('sans certificat à montrer : aucun nom, et jamais de seuil ni de score', () => {
    expect(publicPassport([cert({ holderNamePublic: false })])).toEqual({ holderName: null, certificates: [] });
    expect(JSON.stringify(publicPassport([cert()]))).not.toMatch(/score/i);
  });

  it('jeton : 22 caractères base64url', () => {
    expect(isPassportToken('AbCdEfGhIjKlMnOpQrSt_-')).toBe(true);
    for (const bad of ['', 'x', 'AbCdEfGhIjKlMnOpQrSt_-x', 'AbCdEfGhIjKlMnOpQrSt%2']) expect(isPassportToken(bad)).toBe(false);
  });
});
