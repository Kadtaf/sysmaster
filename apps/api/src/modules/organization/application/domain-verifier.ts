import { Resolver } from 'node:dns/promises';

/** Lit les enregistrements TXT d'un nom DNS (remplacé par un faux en test). */
export abstract class DomainVerifier {
  /** Morceaux de chaque TXT ; [] si le nom n'existe pas ou n'a pas de TXT. */
  abstract txt(name: string): Promise<string[][]>;
}

export class DomainLookupError extends Error {}

/**
 * Résolveur du système (ou DNS_RESOLVERS, séparés par des virgules), délai court : un serveur DNS
 * lent ne doit pas bloquer la page du gestionnaire.
 */
export class DnsDomainVerifier extends DomainVerifier {
  private readonly resolver: Resolver;

  constructor(servers = process.env.DNS_RESOLVERS) {
    super();
    this.resolver = new Resolver({ timeout: 3000, tries: 2 });
    if (servers) this.resolver.setServers(servers.split(',').map((s) => s.trim()).filter(Boolean));
  }

  async txt(name: string): Promise<string[][]> {
    try {
      return await this.resolver.resolveTxt(name);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOTFOUND' || code === 'ENODATA') return [];
      throw new DomainLookupError(code ?? (err as Error).message);
    }
  }
}
