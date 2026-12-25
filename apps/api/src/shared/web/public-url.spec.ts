import { certificatePublicUrl, publicUrlProblem, verifyUrl } from './public-url';

describe('Adresse publique de vérification des certificats', () => {
  it('développement : localhost permis', () => {
    expect(certificatePublicUrl({ NODE_ENV: 'development' })).toEqual({ base: 'http://localhost:3000', problem: null });
    expect(certificatePublicUrl({ SYSMASTER_PUBLIC_URL: 'http://localhost:3000/' })).toEqual({ base: 'http://localhost:3000', problem: null });
  });

  it('SYSMASTER_PUBLIC_URL l’emporte sur PUBLIC_WEB_URL, qui reste le repli des déploiements existants', () => {
    const env = { NODE_ENV: 'production', PUBLIC_WEB_URL: 'https://ancien.sysmaster.fr', SYSMASTER_PUBLIC_URL: 'https://sysmaster.fr/' };
    expect(certificatePublicUrl(env)).toEqual({ base: 'https://sysmaster.fr', problem: null });
    expect(certificatePublicUrl({ NODE_ENV: 'production', PUBLIC_WEB_URL: 'https://ancien.sysmaster.fr' }).problem).toBeNull();
  });

  it('production : jamais de localhost, de HTTP, de réseau privé ni de domaine fictif', () => {
    for (const bad of [
      'http://localhost:3000', 'https://localhost', 'http://sysmaster.fr', 'https://127.0.0.1', 'https://192.168.1.10', 'https://10.0.0.5',
      'https://172.20.0.3', 'https://[::1]', 'https://sysmaster.example.com', 'https://example.com', 'https://votre-domaine.fr',
      'https://app.local', 'https://site.test', 'https://intranet', 'pas une url', 'ftp://sysmaster.fr', 'https://sysmaster.fr/?a=1',
    ]) {
      expect([bad, publicUrlProblem(bad, true)]).toEqual([bad, expect.any(String)]);
    }
    expect(publicUrlProblem('https://certifications.sysmaster.fr', true)).toBeNull();
    // Le défaut de production (rien de renseigné) retombe sur localhost : refusé.
    expect(certificatePublicUrl({ NODE_ENV: 'production' }).problem).toMatch(/HTTPS|domaine/);
  });

  it('lien de vérification : numéro encodé', () => {
    expect(verifyUrl('https://sysmaster.fr', 'SM-2026-WINTEC-TCS2M9')).toBe('https://sysmaster.fr/verify/SM-2026-WINTEC-TCS2M9');
    expect(verifyUrl('https://sysmaster.fr', 'a/b')).toBe('https://sysmaster.fr/verify/a%2Fb');
  });
});
