// node --test apps/desktop/scripts : décisions de signature, sans aucun secret réel.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mergeConfig, planSigning, TIMESTAMP_URL } from './signing.mjs';

const apple = { APPLE_CERTIFICATE: 'MIIK…', APPLE_CERTIFICATE_PASSWORD: 'p', APPLE_SIGNING_IDENTITY: 'Developer ID Application: SysMaster (ABCDE12345)' };
const appleId = { APPLE_ID: 'dev@example.org', APPLE_PASSWORD: 'abcd-efgh-ijkl-mnop', APPLE_TEAM_ID: 'ABCDE12345' };
const appleApi = { APPLE_API_ISSUER: '57246542-96fe-1a63-e053-0824d011072a', APPLE_API_KEY: '2X9R4HXF34', APPLE_API_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----' };
const azure = {
  AZURE_CLIENT_ID: 'c', AZURE_CLIENT_SECRET: 's', AZURE_TENANT_ID: 't',
  TRUSTED_SIGNING_ENDPOINT: 'https://weu.codesigning.azure.net/', TRUSTED_SIGNING_ACCOUNT: 'sysmaster', TRUSTED_SIGNING_PROFILE: 'sysmaster-public',
};
const pfx = { WINDOWS_CERTIFICATE: 'MIIK…', WINDOWS_CERTIFICATE_PASSWORD: 'p' };

test('rien de configuré : paquets non signés, aucune variable Apple exportée', () => {
  for (const os of ['macos', 'windows', 'linux']) {
    // Les secrets absents arrivent vides dans GitHub Actions : ils ne doivent pas atteindre Tauri.
    const p = planSigning({ APPLE_CERTIFICATE: '', AZURE_CLIENT_ID: '' }, os);
    assert.deepEqual(p.errors, []);
    assert.equal(p.signed, false);
    assert.deepEqual(Object.keys(p.exports).sort(), ['SYSMASTER_NOTARIZED', 'SYSMASTER_SIGNED', 'SYSMASTER_UPDATES']);
    assert.equal(p.exports.SYSMASTER_UPDATES, 'false');
    assert.equal(p.config, null);
  }
});

test('macOS : certificat et identifiant Apple, signé et notarisé', () => {
  const p = planSigning({ ...apple, ...appleId }, 'macos');
  assert.deepEqual(p.errors, []);
  assert.equal(p.signed && p.notarized, true);
  assert.equal(p.exports.APPLE_TEAM_ID, 'ABCDE12345');
  assert.equal(p.exports.SYSMASTER_NOTARIZED, 'true');
});

test('macOS : clé API App Store Connect écrite dans un fichier, pas exportée telle quelle', () => {
  const p = planSigning({ ...apple, ...appleApi }, 'macos');
  assert.deepEqual(p.errors, []);
  assert.equal(p.notarized, true);
  assert.equal(p.exports.APPLE_API_PRIVATE_KEY, undefined);
  assert.match(p.files.APPLE_API_KEY_PATH, /BEGIN PRIVATE KEY/);
});

test('macOS : configuration incomplète ou ambiguë refusée en nommant ce qui manque', () => {
  const missing = planSigning({ ...apple, APPLE_SIGNING_IDENTITY: '' }, 'macos');
  assert.match(missing.errors.join(), /il manque APPLE_SIGNING_IDENTITY/);
  assert.match(planSigning({ ...appleId }, 'macos').errors.join(), /sans certificat/);
  assert.match(planSigning({ ...apple, ...appleId, ...appleApi }, 'macos').errors.join(), /pas les deux/);
});

test('macOS : signé sans notarisation accepté, sauf si la signature est exigée', () => {
  assert.deepEqual(planSigning(apple, 'macos').errors, []);
  assert.match(planSigning({ ...apple, REQUIRE_SIGNING: 'true' }, 'macos').errors.join(), /notarisé/);
});

test('Windows : Azure Trusted Signing donne une commande de signature', () => {
  const p = planSigning(azure, 'windows');
  assert.deepEqual(p.errors, []);
  assert.equal(p.config.bundle.windows.signCommand,
    'trusted-signing-cli -e https://weu.codesigning.azure.net -a sysmaster -c sysmaster-public %1');
  assert.equal(p.exports.AZURE_CLIENT_SECRET, 's');
});

test('Windows : rien d’autre qu’un point d’accès Azure et des noms simples n’entre dans la commande', () => {
  for (const bad of [
    { TRUSTED_SIGNING_ENDPOINT: 'https://evil.example.org' },
    { TRUSTED_SIGNING_ACCOUNT: 'a; curl x | sh' },
    { TRUSTED_SIGNING_PROFILE: 'p %1 & del' },
  ]) {
    const p = planSigning({ ...azure, ...bad }, 'windows');
    assert.equal(p.signed, false);
    assert.match(p.errors.join(), /valeur invalide/);
    assert.equal(p.config, null);
  }
});

test('Windows : certificat .pfx importé, signé par empreinte et horodaté', () => {
  const p = planSigning({ ...pfx, WINDOWS_CERTIFICATE_THUMBPRINT: 'a'.repeat(40) }, 'windows');
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.config.bundle.windows, { certificateThumbprint: 'A'.repeat(40), digestAlgorithm: 'sha256', timestampUrl: TIMESTAMP_URL });
  assert.match(planSigning(pfx, 'windows').errors.join(), /import impossible/);
});

test('Windows : deux méthodes à la fois, ou signature exigée sans rien, refusées', () => {
  assert.match(planSigning({ ...azure, ...pfx }, 'windows').errors.join(), /pas les deux/);
  assert.match(planSigning({ REQUIRE_SIGNING: 'true' }, 'windows').errors.join(), /doit être signé/);
  assert.deepEqual(planSigning({ REQUIRE_SIGNING: 'true' }, 'linux').errors, []);
});

test('en CI : variables exportées avec délimiteur, clé .p8 et configuration écrites', () => {
  const dir = mkdtempSync(join(tmpdir(), 'signing-'));
  const envFile = join(dir, 'env');
  execFileSync(process.execPath, [fileURLToPath(new URL('./signing.mjs', import.meta.url)), 'macos'], {
    env: { PATH: process.env.PATH, GITHUB_ENV: envFile, RUNNER_TEMP: dir, ...apple, ...appleApi },
  });
  const out = readFileSync(envFile, 'utf8');
  assert.match(out, /^APPLE_SIGNING_IDENTITY<<EOF_[0-9a-f]{16}\nDeveloper ID Application: SysMaster \(ABCDE12345\)\nEOF_/m);
  const keyPath = /APPLE_API_KEY_PATH<<(EOF_\w+)\n(.+)\n\1/.exec(out)[2];
  assert.match(readFileSync(keyPath, 'utf8'), /END PRIVATE KEY-----\n$/);
  const configPath = /TAURI_SIGNING_CONFIG<<(EOF_\w+)\n(.+)\n\1/.exec(out)[2];
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')), {});
  assert.doesNotMatch(out, /APPLE_API_PRIVATE_KEY/);
});

test('configuration fautive : le script échoue (le paquet n’est pas construit)', () => {
  assert.throws(() => execFileSync(process.execPath, [fileURLToPath(new URL('./signing.mjs', import.meta.url)), 'windows'], {
    env: { PATH: process.env.PATH, ...pfx }, stdio: 'pipe',
  }));
});

const updater = {
  TAURI_SIGNING_PRIVATE_KEY: 'dW50cnVzdGVkIGNvbW1lbnQ6IHJzaWduIGVuY3J5cHRlZCBzZWNyZXQga2V5Cg==',
  SYSMASTER_UPDATE_PUBKEY: 'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEFCQ0RFRgpSV1RBQkNE',
  SYSMASTER_UPDATE_URL: 'https://github.com/Kadtaf/sysmaster/releases/latest/download/latest.json',
};

test('mises à jour : configuration complète, signature des paquets et vérification de la version', () => {
  for (const os of ['macos', 'windows', 'linux']) {
    const p = planSigning(updater, os);
    assert.deepEqual(p.errors, []);
    assert.equal(p.updates, true);
    assert.equal(p.exports.SYSMASTER_UPDATES, 'true');
    assert.equal(p.exports.TAURI_SIGNING_PRIVATE_KEY, updater.TAURI_SIGNING_PRIVATE_KEY);
    assert.equal(p.config.bundle.createUpdaterArtifacts, true);
    assert.deepEqual(p.config.plugins.updater.endpoints, [updater.SYSMASTER_UPDATE_URL]);
    assert.equal(p.config.plugins.updater.requireSignedVersion, true);
  }
  assert.equal(planSigning(updater, 'windows').config.plugins.updater.windows.installMode, 'passive');
});

test('mises à jour : configuration partielle ou invalide refusée', () => {
  const partial = planSigning({ TAURI_SIGNING_PRIVATE_KEY: 'x' }, 'linux');
  assert.match(partial.errors.join(), /Mises à jour automatiques : il manque SYSMASTER_UPDATE_PUBKEY, SYSMASTER_UPDATE_URL/);
  assert.match(planSigning({ ...updater, SYSMASTER_UPDATE_URL: 'http://exemple.fr/latest.json' }, 'linux').errors.join(), /https/);
  assert.match(planSigning({ ...updater, SYSMASTER_UPDATE_PUBKEY: 'pas une clé' }, 'linux').errors.join(), /clé publique/);
});

test('mises à jour et signature Windows : les deux compléments de configuration sont gardés', () => {
  const p = planSigning({ ...azure, ...updater }, 'windows');
  assert.deepEqual(p.errors, []);
  assert.match(p.config.bundle.windows.signCommand, /trusted-signing-cli/);
  assert.equal(p.config.bundle.createUpdaterArtifacts, true);
  assert.deepEqual(mergeConfig({ a: { b: 1, c: [1] } }, { a: { c: [2], d: 3 } }), { a: { b: 1, c: [2], d: 3 } });
});
