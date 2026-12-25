import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash, createPrivateKey, createPublicKey, KeyObject, sign, verify } from 'node:crypto';
import { CertificateSigner, SignatureCheck, SigningKeyRecord, SigningKeyStore } from '../application/certification-ports';

/** En-tête PKCS#8 d'une clé Ed25519 brute de 32 octets. */
const PKCS8_ED25519 = Buffer.from('302e020100300506032b657004220420', 'hex');

/** Identifiant stable d'une clé : empreinte SHA-256 de sa clé publique (SPKI), sans configuration. */
export function keyIdOf(publicKey: KeyObject): string {
  const der = publicKey.export({ type: 'spki', format: 'der' });
  return `ed25519:${createHash('sha256').update(der).digest('hex').slice(0, 16)}`;
}

/**
 * Clé de DÉVELOPPEMENT : dérivée d'une phrase écrite dans ce dépôt, donc connue de tous. Elle n'a
 * aucune valeur de preuve : en production, elle ne signe rien et aucune signature faite avec elle
 * n'est reconnue, même avec CERT_ALLOW_DEV_KEY.
 */
function devPrivateKey(): KeyObject {
  const seed = createHash('sha256').update('sysmaster-dev-only-certificate-key').digest();
  return createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, seed]), format: 'der', type: 'pkcs8' });
}
export const DEV_KEY_ID = keyIdOf(createPublicKey(devPrivateKey()));

interface KnownKey {
  record: SigningKeyRecord;
  key: KeyObject;
}

/**
 * Signature Ed25519 des certificats. Clé privée : CERT_SIGNING_KEY (PEM PKCS#8, « \n » accepté).
 * Elle ne quitte jamais le serveur : seule la clé publique est enregistrée (signing_keys) et publiée.
 *
 * Rotation : remplacer CERT_SIGNING_KEY suffit. La nouvelle clé est enregistrée au démarrage ; les
 * anciennes restent dans signing_keys et vérifient toujours les certificats qu'elles ont signés.
 *
 * Hors production, sans CERT_SIGNING_KEY, la clé de développement signe (pile docker compose locale).
 * En production sans clé utilisable, l'API démarre mais n'ouvre aucun examen : on ne fait pas passer
 * un examen qu'on ne pourrait pas certifier.
 */
@Injectable()
export class Ed25519Signer extends CertificateSigner implements OnModuleInit {
  private readonly logger = new Logger(Ed25519Signer.name);
  private readonly production = process.env.NODE_ENV === 'production';
  private readonly privateKey: KeyObject | null;
  private readonly publicKey: KeyObject | null;
  readonly activeKeyId: string | null;
  private registration: Promise<void> | null = null;
  private known = new Map<string, KnownKey>();
  private loaded: Promise<void> | null = null;

  constructor(private readonly store: SigningKeyStore) {
    super();
    let privateKey: KeyObject | null = null;
    const pem = process.env.CERT_SIGNING_KEY?.replace(/\\n/g, '\n').trim();
    if (pem) {
      privateKey = createPrivateKey(pem);
      if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('CERT_SIGNING_KEY doit être une clé Ed25519.');
      if (this.production && keyIdOf(createPublicKey(privateKey)) === DEV_KEY_ID) {
        this.logger.error('CERT_SIGNING_KEY est la clé de développement, connue de tous : refusée en production. Aucun examen ne sera ouvert.');
        privateKey = null;
      }
    } else if (!this.production) {
      this.logger.warn('CERT_SIGNING_KEY absente : clé de DÉVELOPPEMENT utilisée pour signer les certificats.');
      privateKey = devPrivateKey();
    } else {
      if (process.env.CERT_ALLOW_DEV_KEY === 'true') {
        this.logger.error('CERT_ALLOW_DEV_KEY est ignorée en production : la clé de développement se recalcule depuis le dépôt.');
      }
      this.logger.error('CERT_SIGNING_KEY absente : aucun examen de certification ne sera ouvert.');
    }
    this.privateKey = privateKey;
    this.publicKey = privateKey ? createPublicKey(privateKey) : null;
    this.activeKeyId = this.publicKey ? keyIdOf(this.publicKey) : null;
  }

  async onModuleInit(): Promise<void> {
    // Une base momentanément absente ne doit pas empêcher l'API de démarrer : prepare() réessaie
    // avant chaque certificat.
    await this.prepare().catch((err: Error) => this.logger.error(`Clé de signature non enregistrée : ${err.message}`));
  }

  get ready(): boolean {
    return this.privateKey !== null;
  }

  prepare(): Promise<void> {
    if (!this.publicKey || !this.activeKeyId) return Promise.resolve();
    this.registration ??= this.store
      .register({ keyId: this.activeKeyId, publicKeyPem: this.publicKeyPem(), isDev: this.activeKeyId === DEV_KEY_ID })
      .then(() => {
        this.loaded = null;
      })
      .catch((err) => {
        this.registration = null;
        throw err;
      });
    return this.registration;
  }

  sign(payload: string): string {
    if (!this.privateKey) throw new Error('clé de signature des certificats absente');
    return sign(null, Buffer.from(payload, 'utf8'), this.privateKey).toString('base64url');
  }

  async verify(payload: string, signature: string, keyId: string | null): Promise<SignatureCheck> {
    const candidates = await this.candidates(keyId);
    if (candidates.length === 0) return { valid: false, keyId, reason: keyId ? 'unknown_key' : 'no_key' };
    const bytes = Buffer.from(signature, 'base64url');
    for (const k of candidates) {
      let ok = false;
      try {
        ok = verify(null, Buffer.from(payload, 'utf8'), k.key, bytes);
      } catch {
        ok = false;
      }
      if (!ok) continue;
      // Signature mathématiquement juste, mais avec une clé que tout le monde peut recalculer.
      if (this.production && (k.record.isDev || k.record.keyId === DEV_KEY_ID)) {
        return { valid: false, keyId: k.record.keyId, reason: 'dev_key_in_production' };
      }
      return { valid: true, keyId: k.record.keyId, reason: 'ok' };
    }
    return { valid: false, keyId, reason: 'mismatch' };
  }

  publicKeyPem(): string {
    return this.publicKey?.export({ type: 'spki', format: 'pem' }).toString() ?? '';
  }

  async publicKeys(): Promise<(SigningKeyRecord & { active: boolean })[]> {
    await this.load();
    return [...this.known.values()]
      .map((k) => ({ ...k.record, active: k.record.keyId === this.activeKeyId }))
      .filter((k) => !(this.production && (k.isDev || k.keyId === DEV_KEY_ID)))
      .sort((a, b) => a.firstSeenAt.getTime() - b.firstSeenAt.getTime());
  }

  /** La clé désignée, ou, pour un certificat v1 sans clé désignée, toutes les clés connues. */
  private async candidates(keyId: string | null): Promise<KnownKey[]> {
    await this.load();
    if (keyId) {
      if (!this.known.has(keyId)) {
        // Clé enregistrée par une autre instance depuis le dernier chargement.
        this.loaded = null;
        await this.load();
      }
      const k = this.known.get(keyId);
      return k ? [k] : [];
    }
    return [...this.known.values()];
  }

  private activeEntry(): KnownKey | null {
    if (!this.publicKey || !this.activeKeyId) return null;
    return {
      record: { keyId: this.activeKeyId, publicKeyPem: this.publicKeyPem(), isDev: this.activeKeyId === DEV_KEY_ID, firstSeenAt: new Date() },
      key: this.publicKey,
    };
  }

  /** Charge les clés connues. Base injoignable : la clé active seule, sans garder ce repli en cache. */
  private load(): Promise<void> {
    this.loaded ??= this.store.all().then(
      (records) => {
        const known = new Map<string, KnownKey>();
        for (const record of records) known.set(record.keyId, { record, key: createPublicKey(record.publicKeyPem) });
        const active = this.activeEntry();
        if (active && !known.has(active.record.keyId)) known.set(active.record.keyId, active);
        this.known = known;
      },
      (err: Error) => {
        this.logger.warn(`Clés de vérification illisibles, clé active seule : ${err.message}`);
        this.loaded = null;
        const active = this.activeEntry();
        if (this.known.size === 0 && active) this.known = new Map([[active.record.keyId, active]]);
      },
    );
    return this.loaded;
  }
}

/** Clés en mémoire : tests unitaires. */
export class InMemorySigningKeyStore extends SigningKeyStore {
  readonly keys = new Map<string, SigningKeyRecord>();

  async register(key: { keyId: string; publicKeyPem: string; isDev: boolean }): Promise<void> {
    if (!this.keys.has(key.keyId)) this.keys.set(key.keyId, { ...key, firstSeenAt: new Date() });
  }

  async all(): Promise<SigningKeyRecord[]> {
    return [...this.keys.values()];
  }
}
