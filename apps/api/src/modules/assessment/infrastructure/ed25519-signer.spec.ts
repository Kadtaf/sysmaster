import { generateKeyPairSync } from 'node:crypto';
import { canonical, canonicalV2, expiry, SignedContentV2 } from '../domain/certification';
import { DEV_KEY_ID, Ed25519Signer, InMemorySigningKeyStore } from './ed25519-signer';

const now = new Date('2026-11-24T12:00:00Z');

/** Exécute fn avec des variables d'environnement temporaires. */
async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T> | T): Promise<T> {
  const saved = { ...process.env };
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    process.env = saved;
  }
}

const pemOf = () => generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().replace(/\n/g, '\\n');

function content(keyId: string, overrides: Partial<SignedContentV2> = {}): SignedContentV2 {
  return {
    keyId, id: '6f1d2c3b-0000-4000-8000-000000000001', serial: 'SM-2026-LINADM-23456Z', code: 'LINUX-ADMIN', frameworkVersion: null,
    userId: '6f1d2c3b-0000-4000-8000-0000000000aa', holderName: 'Ada Lovelace', issuedAt: now, expiresAt: expiry(now, 36),
    examSessionId: '6f1d2c3b-0000-4000-8000-0000000000bb', score: 85, passScore: 70, labs: ['linux-port-80-occupe', 'linux-disque-plein-nginx'],
    ...overrides,
  };
}

describe('Signature des certificats', () => {
  const v1 = { serial: 'SM-2026-LINADM-23456Z', code: 'LINUX-ADMIN', holderName: 'Ada Lovelace', issuedAt: now, expiresAt: expiry(now, 36) };

  it('signature valide ; toute modification du contenu signé (v2) l’invalide', async () => {
    const signer = new Ed25519Signer(new InMemorySigningKeyStore());
    await signer.prepare();
    const keyId = signer.activeKeyId!;
    const sig = signer.sign(canonicalV2(content(keyId)));
    expect(await signer.verify(canonicalV2(content(keyId)), sig, keyId)).toEqual({ valid: true, keyId, reason: 'ok' });
    for (const tampered of [
      { holderName: 'Ada Lovelac3' }, { score: 99 }, { passScore: 50 }, { labs: ['linux-port-80-occupe'] }, { expiresAt: null },
      { userId: '6f1d2c3b-0000-4000-8000-0000000000cc' }, { code: 'LINUX-EXPERT' }, { frameworkVersion: 'linux-admin@2' },
    ] as Partial<SignedContentV2>[]) {
      expect(await signer.verify(canonicalV2(content(keyId, tampered)), sig, keyId)).toMatchObject({ valid: false, reason: 'mismatch' });
    }
    expect(await signer.verify(canonicalV2(content(keyId)), 'pas-une-signature', keyId)).toMatchObject({ valid: false });
  });

  it('v2 : l’ordre des labs ne change rien, un séparateur dans le nom ne se confond avec aucun champ', () => {
    const a = canonicalV2(content('k', { labs: ['b', 'a'] }));
    expect(a).toBe(canonicalV2(content('k', { labs: ['a', 'b'] })));
    expect(canonicalV2(content('k', { holderName: 'Ada|LINUX-EXPERT' }))).not.toBe(canonicalV2(content('k', { holderName: 'Ada', code: 'LINUX-EXPERT' })));
  });

  it('identifiant de clé : stable pour la clé de développement, différent pour une vraie clé', async () => {
    const dev = new Ed25519Signer(new InMemorySigningKeyStore());
    expect(dev.activeKeyId).toBe(DEV_KEY_ID);
    expect(DEV_KEY_ID).toMatch(/^ed25519:[0-9a-f]{16}$/);
    const real = await withEnv({ CERT_SIGNING_KEY: pemOf() }, () => new Ed25519Signer(new InMemorySigningKeyStore()));
    expect(real.activeKeyId).not.toBe(DEV_KEY_ID);
    expect(real.publicKeyPem()).toContain('BEGIN PUBLIC KEY');
  });

  it('rotation : après un changement de clé, les certificats de l’ancienne clé se vérifient toujours', async () => {
    const store = new InMemorySigningKeyStore();
    const before = await withEnv({ CERT_SIGNING_KEY: pemOf() }, () => new Ed25519Signer(store));
    await before.prepare();
    const oldId = before.activeKeyId!;
    const oldSig = before.sign(canonicalV2(content(oldId)));
    const oldV1 = before.sign(canonical(v1));

    const after = await withEnv({ CERT_SIGNING_KEY: pemOf() }, () => new Ed25519Signer(store));
    await after.prepare();
    expect(after.activeKeyId).not.toBe(oldId);
    expect(await after.verify(canonicalV2(content(oldId)), oldSig, oldId)).toEqual({ valid: true, keyId: oldId, reason: 'ok' });
    // Ancien certificat v1, sans clé désignée : retrouvé parmi les clés connues.
    expect(await after.verify(canonical(v1), oldV1, null)).toEqual({ valid: true, keyId: oldId, reason: 'ok' });
    // La signature ne peut pas être attribuée à une autre clé.
    expect(await after.verify(canonicalV2(content(oldId)), oldSig, after.activeKeyId)).toMatchObject({ valid: false });
    const keys = await after.publicKeys();
    expect(keys.map((k) => [k.keyId, k.active])).toEqual([[oldId, false], [after.activeKeyId, true]]);
  });

  it('clé inconnue : jamais valide', async () => {
    const signer = new Ed25519Signer(new InMemorySigningKeyStore());
    expect(await signer.verify('x', signer.sign('x'), 'ed25519:0000000000000000')).toEqual({ valid: false, keyId: 'ed25519:0000000000000000', reason: 'unknown_key' });
  });

  it('en production sans clé : aucune signature possible, et CERT_ALLOW_DEV_KEY n’y change rien', async () => {
    const devSig = new Ed25519Signer(new InMemorySigningKeyStore()).sign(canonical(v1));
    await withEnv({ NODE_ENV: 'production', CERT_SIGNING_KEY: undefined, CERT_ALLOW_DEV_KEY: 'true' }, async () => {
      const none = new Ed25519Signer(new InMemorySigningKeyStore());
      expect(none.ready).toBe(false);
      expect(none.activeKeyId).toBeNull();
      expect(() => none.sign('x')).toThrow();
      expect(await none.verify(canonical(v1), devSig, null)).toMatchObject({ valid: false });
      expect(none.publicKeyPem()).toBe('');
    });
  });

  it('en production, une signature de la clé de développement n’est jamais reconnue, même enregistrée', async () => {
    const store = new InMemorySigningKeyStore();
    const dev = new Ed25519Signer(store);
    await dev.prepare();
    const devSig = dev.sign(canonicalV2(content(DEV_KEY_ID)));
    await withEnv({ NODE_ENV: 'production', CERT_SIGNING_KEY: pemOf() }, async () => {
      const prod = new Ed25519Signer(store);
      expect(await prod.verify(canonicalV2(content(DEV_KEY_ID)), devSig, DEV_KEY_ID)).toEqual({ valid: false, keyId: DEV_KEY_ID, reason: 'dev_key_in_production' });
      expect((await prod.publicKeys()).map((k) => k.keyId)).not.toContain(DEV_KEY_ID);
    });
  });

  it('en production, la clé de développement fournie comme CERT_SIGNING_KEY est refusée', async () => {
    // Même clé que la clé de développement, au format PEM.
    const devPem = (new Ed25519Signer(new InMemorySigningKeyStore()) as unknown as { privateKey: { export(o: object): string } })
      .privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    await withEnv({ NODE_ENV: 'production', CERT_SIGNING_KEY: devPem }, () => {
      expect(new Ed25519Signer(new InMemorySigningKeyStore()).ready).toBe(false);
    });
  });

  it('base des clés injoignable : la clé active vérifie quand même ses signatures', async () => {
    const broken = new InMemorySigningKeyStore();
    broken.all = () => Promise.reject(new Error('base injoignable'));
    const signer = new Ed25519Signer(broken);
    const keyId = signer.activeKeyId!;
    const sig = signer.sign(canonicalV2(content(keyId)));
    expect(await signer.verify(canonicalV2(content(keyId)), sig, keyId)).toMatchObject({ valid: true });
  });
});
