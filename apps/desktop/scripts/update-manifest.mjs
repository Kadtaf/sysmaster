#!/usr/bin/env node
// Manifeste des mises à jour automatiques (latest.json), lu par l'application de bureau au lancement.
//
// Usage en CI : node apps/desktop/scripts/update-manifest.mjs <dossier des paquets> <version> <url de base>
//   <dossier> : les artefacts du workflow « Bureau » (un sous-dossier par système) ;
//   <url de base> : adresse où les fichiers seront publiés (ex. https://github.com/<dépôt>/releases/download/bureau-v0.2.0).
// Écrit latest.json dans le dossier et affiche la liste des fichiers à publier.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Paquet de mise à jour de chaque cible, d'après son nom. macOS : l'archive .app.tar.gz (le runner
 * macOS de GitHub est un Mac Apple Silicon) ; Windows : l'installateur NSIS ; Linux : l'AppImage.
 */
export const TARGETS = [
  { key: 'darwin-aarch64', match: (n) => n.endsWith('.app.tar.gz') },
  { key: 'windows-x86_64', match: (n) => n.endsWith('-setup.exe') },
  { key: 'linux-x86_64', match: (n) => n.endsWith('.AppImage') },
];

const SEMVER = /^\d+\.\d+\.\d+$/;

/**
 * Fonction pure (testée). `files` : noms de fichiers trouvés ; `signatureOf(nom)` : contenu du .sig.
 * Une cible sans paquet ou sans signature est une erreur : on ne publie pas une mise à jour partielle.
 */
export function buildManifest({ version, notes = '', pubDate, baseUrl, files, signatureOf }) {
  const errors = [];
  if (!SEMVER.test(version)) errors.push(`Version « ${version} » invalide (attendu : 1.2.3).`);
  if (!/^https:\/\/\S+$/.test(baseUrl)) errors.push('Adresse de publication https:// attendue.');
  const platforms = {};
  const assets = [];
  for (const t of TARGETS) {
    const found = files.filter((f) => t.match(basename(f)));
    if (found.length !== 1) {
      errors.push(`${t.key} : ${found.length === 0 ? 'aucun paquet' : `${found.length} paquets`} de mise à jour.`);
      continue;
    }
    const file = found[0];
    const signature = signatureOf(file);
    if (!signature) {
      errors.push(`${t.key} : signature ${basename(file)}.sig absente (clé TAURI_SIGNING_PRIVATE_KEY ?).`);
      continue;
    }
    platforms[t.key] = { signature: signature.trim(), url: `${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(basename(file))}` };
    assets.push(file, `${file}.sig`);
  }
  return { manifest: { version, notes, pub_date: pubDate, platforms }, assets, errors };
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function main() {
  const [dir, version, baseUrl] = process.argv.slice(2);
  if (!dir || !version || !baseUrl) {
    console.error('Usage : update-manifest.mjs <dossier> <version> <url de base>');
    process.exit(2);
  }
  const all = walk(dir);
  const { manifest, assets, errors } = buildManifest({
    version, baseUrl, pubDate: new Date().toISOString(), notes: process.env.RELEASE_NOTES ?? '',
    files: all.filter((f) => !f.endsWith('.sig')),
    signatureOf: (f) => (all.includes(`${f}.sig`) ? readFileSync(`${f}.sig`, 'utf8') : null),
  });
  if (errors.length) {
    for (const e of errors) console.error(`::error::${e}`);
    process.exit(1);
  }
  const out = join(dir, 'latest.json');
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log([out, ...assets].join('\n'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
