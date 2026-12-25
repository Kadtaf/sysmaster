import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database.module';
import { SigningKeyRecord, SigningKeyStore } from '../application/certification-ports';

/** Clés publiques de signature (assessment.signing_keys) : ajoutées, jamais supprimées. */
@Injectable()
export class PgSigningKeyStore extends SigningKeyStore {
  constructor(private readonly db: Database) {
    super();
  }

  async register(key: { keyId: string; publicKeyPem: string; isDev: boolean }): Promise<void> {
    await this.db.query(
      `INSERT INTO assessment.signing_keys (key_id, public_key_pem, is_dev) VALUES ($1, $2, $3) ON CONFLICT (key_id) DO NOTHING`,
      [key.keyId, key.publicKeyPem, key.isDev],
    );
  }

  async all(): Promise<SigningKeyRecord[]> {
    const { rows } = await this.db.query<{ key_id: string; public_key_pem: string; is_dev: boolean; first_seen_at: Date }>(
      `SELECT key_id, public_key_pem, is_dev, first_seen_at FROM assessment.signing_keys ORDER BY first_seen_at`,
    );
    return rows.map((r) => ({ keyId: r.key_id, publicKeyPem: r.public_key_pem, isDev: r.is_dev, firstSeenAt: r.first_seen_at }));
  }
}
