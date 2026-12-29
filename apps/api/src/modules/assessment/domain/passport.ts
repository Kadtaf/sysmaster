import type { CertificateDto, SkillPassportDto } from '@sysmaster/contracts';

/** Jeton d'adresse d'un passeport : 16 octets aléatoires en base64url. */
export function isPassportToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{22}$/.test(token);
}

/**
 * Ce que montre un passeport : les certificats valides, bien signés, dont le nom est public, un seul
 * par certification (le plus récent). Un certificat au nom masqué est laissé de côté : le réunir ici
 * avec un nom révélerait son titulaire. Champs recopiés un par un : rien d'autre ne sort par mégarde.
 */
export function publicPassport(certificates: CertificateDto[]): SkillPassportDto {
  const latest = new Map<string, CertificateDto>();
  for (const c of certificates) {
    if (c.status !== 'valid' || !c.signatureValid || !c.holderNamePublic) continue;
    const seen = latest.get(c.certification.code);
    if (!seen || c.issuedAt > seen.issuedAt) latest.set(c.certification.code, c);
  }
  const shown = [...latest.values()].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  return {
    holderName: shown[0]?.holderName ?? null,
    certificates: shown.map((c) => ({
      serial: c.serial,
      certification: {
        code: c.certification.code, title: c.certification.title, level: c.certification.level,
        tier: c.certification.tier, description: c.certification.description,
      },
      labs: c.evaluation.labs.map((l) => l.title),
      framework: c.framework,
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
    })),
  };
}
