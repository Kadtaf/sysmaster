// node --test apps/desktop/scripts : manifeste des mises à jour, sans aucun paquet réel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildManifest } from './update-manifest.mjs';

const files = [
  'dist/sysmaster-desktop-macOS/macos/SysMaster.app.tar.gz',
  'dist/sysmaster-desktop-macOS/dmg/SysMaster_0.2.0_aarch64.dmg',
  'dist/sysmaster-desktop-Windows/nsis/SysMaster_0.2.0_x64-setup.exe',
  'dist/sysmaster-desktop-Windows/msi/SysMaster_0.2.0_x64_fr-FR.msi',
  'dist/sysmaster-desktop-Linux/appimage/SysMaster_0.2.0_amd64.AppImage',
  'dist/sysmaster-desktop-Linux/deb/SysMaster_0.2.0_amd64.deb',
];
const base = { version: '0.2.0', pubDate: '2026-12-18T18:00:00.000Z', baseUrl: 'https://github.com/Kadtaf/sysmaster/releases/download/bureau-v0.2.0/' };

test('une entrée signée par système, avec l’adresse de publication', () => {
  const { manifest, assets, errors } = buildManifest({ ...base, files, signatureOf: (f) => `sig de ${f}\n` });
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(manifest.platforms).sort(), ['darwin-aarch64', 'linux-x86_64', 'windows-x86_64']);
  assert.equal(manifest.platforms['windows-x86_64'].url, 'https://github.com/Kadtaf/sysmaster/releases/download/bureau-v0.2.0/SysMaster_0.2.0_x64-setup.exe');
  assert.equal(manifest.platforms['darwin-aarch64'].signature, `sig de ${files[0]}`);
  assert.equal(manifest.pub_date, base.pubDate);
  assert.equal(assets.length, 6);
  assert.ok(assets.includes(`${files[4]}.sig`));
});

test('paquet ou signature manquant : rien n’est publié', () => {
  const noLinux = buildManifest({ ...base, files: files.filter((f) => !f.endsWith('.AppImage')), signatureOf: () => 'sig' });
  assert.match(noLinux.errors.join(), /linux-x86_64 : aucun paquet/);
  const unsigned = buildManifest({ ...base, files, signatureOf: (f) => (f.endsWith('.exe') ? null : 'sig') });
  assert.match(unsigned.errors.join(), /windows-x86_64 : signature/);
});

test('version et adresse vérifiées', () => {
  assert.match(buildManifest({ ...base, version: 'v0.2', files, signatureOf: () => 's' }).errors.join(), /Version/);
  assert.match(buildManifest({ ...base, baseUrl: 'http://exemple.fr', files, signatureOf: () => 's' }).errors.join(), /https/);
});
