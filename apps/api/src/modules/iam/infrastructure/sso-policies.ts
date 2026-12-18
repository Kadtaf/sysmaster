import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database.module';
import { SsoPolicy } from '../domain/identity';

/**
 * SSO exigé par domaine d'adresse (organisations, migration 037). Lu à chaque requête authentifiée :
 * gardé 60 s en mémoire par domaine. Activer ou couper l'obligation prend donc effet en une minute.
 */
@Injectable()
export class SsoPolicies {
  static readonly TTL_MS = 60_000;
  private readonly cache = new Map<string, { policy: SsoPolicy | null; until: number }>();

  constructor(private readonly db: Database) {}

  async forEmail(email: string, now = Date.now()): Promise<SsoPolicy | null> {
    const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
    if (!domain) return null;
    const hit = this.cache.get(domain);
    if (hit && now < hit.until) return hit.policy;
    const { rows } = await this.db.query<{ sso_idp_alias: string; sso_enforced: boolean }>(
      `SELECT o.sso_idp_alias, o.sso_enforced FROM iam.organization_domains d JOIN iam.organizations o ON o.id = d.organization_id
        WHERE d.domain = $1 AND d.verified_at IS NOT NULL AND o.sso_idp_alias IS NOT NULL`,
      [domain],
    );
    const policy = rows[0] ? { idpAlias: rows[0].sso_idp_alias, enforced: rows[0].sso_enforced } : null;
    this.cache.set(domain, { policy, until: now + SsoPolicies.TTL_MS });
    if (this.cache.size > 10_000) this.cache.delete(this.cache.keys().next().value!);
    return policy;
  }

  /** Après un changement fait par cette instance : prise en compte immédiate ici, en 60 s ailleurs. */
  forget(domain?: string) {
    if (domain) this.cache.delete(domain.toLowerCase());
    else this.cache.clear();
  }
}
