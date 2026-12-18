#!/usr/bin/env node
// Signature des paquets de bureau (workflow « Bureau », README « Réglages à fournir », réglage 6).
//
// Lit les secrets et variables du dépôt, décide ce qui peut être signé sur le système courant, et :
//  - n'exporte vers les étapes suivantes que les variables renseignées (Tauri tente de signer dès
//    qu'une variable Apple existe, même vide) ;
//  - écrit le complément de configuration Tauri (signature Windows) ;
//  - refuse une configuration à moitié faite, plutôt qu'un paquet signé à moitié ;
//  - avec REQUIRE_SIGNING=true, refuse de construire un paquet macOS ou Windows non signé.
//
// Usage en CI : node apps/desktop/scripts/signing.mjs <macos|windows|linux>
// Sans GITHUB_ENV, affiche seulement le plan (essai en local, aucun secret écrit).
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const APPLE_CERT = ['APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_SIGNING_IDENTITY'];
const APPLE_ID = ['APPLE_ID', 'APPLE_PASSWORD', 'APPLE_TEAM_ID'];
const APPLE_API = ['APPLE_API_ISSUER', 'APPLE_API_KEY', 'APPLE_API_PRIVATE_KEY'];
const AZURE = ['AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET', 'AZURE_TENANT_ID', 'TRUSTED_SIGNING_ENDPOINT', 'TRUSTED_SIGNING_ACCOUNT', 'TRUSTED_SIGNING_PROFILE'];
const PFX = ['WINDOWS_CERTIFICATE', 'WINDOWS_CERTIFICATE_PASSWORD'];
// Mises à jour automatiques : clé de signature minisign (secret), clé publique et manifeste (variables).
const UPDATER = ['TAURI_SIGNING_PRIVATE_KEY', 'SYSMASTER_UPDATE_PUBKEY', 'SYSMASTER_UPDATE_URL'];
// Clé publique telle que l'affiche `tauri signer generate` (base64 d'un fichier minisign).
const PUBKEY = /^[A-Za-z0-9+/]{40,}={0,2}$/;

/** Fusion profonde de compléments de configuration Tauri (objets seulement ; un tableau remplace). */
export function mergeConfig(a, b) {
  if (!a) return b;
  if (!b) return a;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' ? mergeConfig(out[k], v) : v;
  }
  return out;
}

/** Horodatage RFC 3161 : la signature reste valide après l'expiration du certificat. */
export const TIMESTAMP_URL = 'http://timestamp.digicert.com';
// Ces valeurs entrent dans une commande lancée par Tauri : formes strictes, rien d'autre ne passe.
const AZURE_ENDPOINT = /^https:\/\/[a-z0-9]+\.codesigning\.azure\.net\/?$/;
const AZURE_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{1,62}[A-Za-z0-9]$/;
const THUMBPRINT = /^[0-9A-Fa-f]{40}$/;

const filled = (env, k) => typeof env[k] === 'string' && env[k].trim() !== '';

/** Groupe de variables : complet, absent, ou incomplet (erreur qui nomme ce qui manque). */
function group(env, keys, label, errors) {
  const present = keys.filter((k) => filled(env, k));
  if (present.length === 0) return false;
  if (present.length < keys.length) {
    errors.push(`${label} : il manque ${keys.filter((k) => !filled(env, k)).join(', ')}.`);
    return false;
  }
  return true;
}

/**
 * Décide la signature pour un système. Fonction pure (testée) : ne lit ni n'écrit rien.
 * @returns {{ signed: boolean, notarized: boolean, updates: boolean, exports: Record<string,string>, files: Record<string,string>, config: object|null, summary: string[], errors: string[] }}
 */
export function planSigning(env, platform) {
  const errors = [];
  const summary = [];
  const exports = {};
  const files = {};
  let config = null;
  let signed = false;
  let notarized = false;
  const require = env.REQUIRE_SIGNING === 'true';

  if (platform === 'macos') {
    const cert = group(env, APPLE_CERT, 'Signature macOS', errors);
    const byId = group(env, APPLE_ID, 'Notarisation (identifiant Apple)', errors);
    const byApi = group(env, APPLE_API, 'Notarisation (clé API App Store Connect)', errors);
    if (byId && byApi) errors.push('Notarisation : renseignez l’identifiant Apple ou la clé API, pas les deux.');
    if ((byId || byApi) && !cert) errors.push('Notarisation sans certificat « Developer ID Application » : ajoutez d’abord APPLE_CERTIFICATE.');
    if (cert) {
      signed = true;
      for (const k of APPLE_CERT) exports[k] = env[k];
      summary.push(`macOS : signé (${env.APPLE_SIGNING_IDENTITY}).`);
      if (byId && !byApi) {
        notarized = true;
        for (const k of APPLE_ID) exports[k] = env[k];
      } else if (byApi && !byId) {
        notarized = true;
        exports.APPLE_API_ISSUER = env.APPLE_API_ISSUER;
        exports.APPLE_API_KEY = env.APPLE_API_KEY;
        // Tauri lit la clé .p8 dans un fichier : il est écrit dans le dossier temporaire du runner.
        files.APPLE_API_KEY_PATH = env.APPLE_API_PRIVATE_KEY;
      }
      summary.push(notarized
        ? 'macOS : notarisé par Apple (s’ouvre sans avertissement).'
        : 'macOS : signé mais pas notarisé, macOS bloquera quand même l’ouverture d’un paquet téléchargé.');
    } else {
      summary.push('macOS : non signé (aucun certificat Apple).');
    }
    if (require && !(signed && notarized)) errors.push('Signature exigée : le paquet macOS doit être signé et notarisé.');
  } else if (platform === 'windows') {
    const azure = group(env, AZURE, 'Signature Windows (Azure Trusted Signing)', errors);
    const pfx = group(env, PFX, 'Signature Windows (certificat .pfx)', errors);
    if (azure && pfx) errors.push('Signature Windows : choisissez Azure Trusted Signing ou un certificat .pfx, pas les deux.');
    else if (azure) {
      const bad = [];
      if (!AZURE_ENDPOINT.test(env.TRUSTED_SIGNING_ENDPOINT)) bad.push('TRUSTED_SIGNING_ENDPOINT (ex. https://weu.codesigning.azure.net)');
      if (!AZURE_NAME.test(env.TRUSTED_SIGNING_ACCOUNT)) bad.push('TRUSTED_SIGNING_ACCOUNT');
      if (!AZURE_NAME.test(env.TRUSTED_SIGNING_PROFILE)) bad.push('TRUSTED_SIGNING_PROFILE');
      if (bad.length) errors.push(`Azure Trusted Signing : valeur invalide pour ${bad.join(', ')}.`);
      else {
        signed = true;
        for (const k of ['AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET', 'AZURE_TENANT_ID']) exports[k] = env[k];
        const endpoint = env.TRUSTED_SIGNING_ENDPOINT.replace(/\/$/, '');
        config = { bundle: { windows: {
          signCommand: `trusted-signing-cli -e ${endpoint} -a ${env.TRUSTED_SIGNING_ACCOUNT} -c ${env.TRUSTED_SIGNING_PROFILE} %1`,
        } } };
        summary.push(`Windows : signé par Azure Trusted Signing (compte ${env.TRUSTED_SIGNING_ACCOUNT}).`);
      }
    } else if (pfx) {
      // Le certificat est importé par l'étape précédente du workflow, qui donne son empreinte.
      if (!THUMBPRINT.test(env.WINDOWS_CERTIFICATE_THUMBPRINT ?? '')) {
        errors.push('Certificat .pfx : import impossible (mot de passe faux, ou fichier sans clé privée ?).');
      } else {
        signed = true;
        config = { bundle: { windows: {
          certificateThumbprint: env.WINDOWS_CERTIFICATE_THUMBPRINT.toUpperCase(),
          digestAlgorithm: 'sha256',
          timestampUrl: TIMESTAMP_URL,
        } } };
        summary.push('Windows : signé avec le certificat .pfx, horodaté.');
      }
    } else {
      summary.push('Windows : non signé (SmartScreen affichera « éditeur inconnu »).');
    }
    if (require && !signed) errors.push('Signature exigée : le paquet Windows doit être signé.');
  } else if (platform === 'linux') {
    summary.push('Linux : paquets .deb et .AppImage non signés (les distributions vérifient la somme publiée avec la version).');
  } else {
    errors.push(`Système inconnu : ${platform} (macos, windows ou linux).`);
  }

  // Mises à jour automatiques : indépendantes de la signature du système, mêmes règles partout.
  let updates = false;
  if (['macos', 'windows', 'linux'].includes(platform) && group(env, UPDATER, 'Mises à jour automatiques', errors)) {
    const url = env.SYSMASTER_UPDATE_URL.trim();
    const pubkey = env.SYSMASTER_UPDATE_PUBKEY.trim();
    if (!/^https:\/\/[^\s]+$/.test(url)) errors.push('SYSMASTER_UPDATE_URL : adresse https:// du fichier latest.json attendue.');
    else if (!PUBKEY.test(pubkey)) errors.push('SYSMASTER_UPDATE_PUBKEY : collez la clé publique affichée par « tauri signer generate » (une ligne base64).');
    else {
      updates = true;
      exports.TAURI_SIGNING_PRIVATE_KEY = env.TAURI_SIGNING_PRIVATE_KEY;
      if (filled(env, 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD')) exports.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
      config = mergeConfig(config, {
        bundle: { createUpdaterArtifacts: true },
        plugins: { updater: {
          pubkey,
          endpoints: [url],
          // Refuse un manifeste qui annonce une version avec le paquet signé d'une autre (retour forcé en arrière).
          requireSignedVersion: true,
          ...(platform === 'windows' ? { windows: { installMode: 'passive' } } : {}),
        } },
      });
      summary.push(platform === 'linux'
        ? 'Mises à jour automatiques : activées pour l’AppImage (le paquet .deb se met à jour par le gestionnaire de paquets).'
        : 'Mises à jour automatiques : activées, paquets signés pour la mise à jour.');
    }
  } else if (['macos', 'windows', 'linux'].includes(platform)) {
    summary.push('Mises à jour automatiques : désactivées (README « Réglages à fournir », réglage 6).');
  }

  exports.SYSMASTER_SIGNED = String(signed);
  exports.SYSMASTER_NOTARIZED = String(notarized);
  exports.SYSMASTER_UPDATES = String(updates);
  return { signed, notarized, updates, exports, files, config, summary, errors };
}

/** Écrit une variable pour les étapes suivantes (forme à délimiteur : supporte les retours à la ligne). */
function exportVar(path, key, value) {
  const eof = `EOF_${randomBytes(8).toString('hex')}`;
  appendFileSync(path, `${key}<<${eof}\n${value}\n${eof}\n`);
}

function main() {
  const platform = process.argv[2];
  const plan = planSigning(process.env, platform);
  const ci = process.env.GITHUB_ENV;
  const lines = [...plan.summary, ...plan.errors.map((e) => `Erreur : ${e}`)];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Signature (${platform})\n\n${lines.map((l) => `- ${l}`).join('\n')}\n\n`);
  }
  if (plan.errors.length) process.exit(1);
  if (!ci) return; // Essai local : plan affiché, rien d'écrit.

  const dir = join(process.env.RUNNER_TEMP ?? process.cwd(), 'sysmaster-signing');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const [key, content] of Object.entries(plan.files)) {
    const file = join(dir, `${key.toLowerCase()}.p8`);
    writeFileSync(file, content.endsWith('\n') ? content : `${content}\n`, { mode: 0o600 });
    exportVar(ci, key, file);
  }
  for (const [key, value] of Object.entries(plan.exports)) exportVar(ci, key, value);
  // Toujours un fichier de configuration à fusionner : vide quand rien n'est à ajouter.
  const configFile = join(dir, 'tauri.signing.json');
  writeFileSync(configFile, JSON.stringify(plan.config ?? {}, null, 2));
  exportVar(ci, 'TAURI_SIGNING_CONFIG', configFile);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
