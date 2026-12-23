#!/usr/bin/env node
// Génère db/seeds/019_fiches_anglais.sql à partir de db/content/en/*.mjs.
// Usage : node infra/scripts/build-translation-seed.mjs [--check]
//   --check : échoue si le fichier généré n'est pas à jour (utilisé par la CI).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandTranslations } from '../../db/content/en/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'db', 'seeds', '019_fiches_anglais.sql');

const json = (v) => {
  const s = JSON.stringify(v);
  if (s.includes('$json$')) throw new Error('Le contenu ne doit pas contenir « $json$ »');
  return `$json$${s}$json$::jsonb`;
};
const lit = (s) => `'${String(s).replaceAll("'", "''")}'`;

const entries = Object.entries(commandTranslations).sort(([a], [b]) => a.localeCompare(b));
for (const [slug, t] of entries) {
  if (!t.summary) throw new Error(`${slug} : résumé manquant`);
}

const sql = `-- =============================================================================
-- FICHIER GÉNÉRÉ par infra/scripts/build-translation-seed.mjs à partir de db/content/en/.
-- Ne pas modifier à la main : modifier db/content/en puis relancer le script.
--
-- ${entries.length} fiches commandes traduites en anglais (non relues : reviewed = false).
-- Rejouable : une traduction relue n'est jamais réécrite ; une traduction non relue est mise à
-- jour si le texte a changé, et prend alors la date de la fiche française comme référence.
-- Une fiche absente de la base (pas encore publiée) est ignorée.
-- =============================================================================
BEGIN;

CREATE FUNCTION pg_temp.seed_translation(p_slug text, p_content jsonb) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO kb.command_translations (command_id, locale, content, source_updated_at)
  SELECT id, 'en', p_content, updated_at FROM kb.commands WHERE slug = p_slug
  ON CONFLICT (command_id, locale) DO UPDATE
    SET content = EXCLUDED.content, source_updated_at = EXCLUDED.source_updated_at
    WHERE NOT kb.command_translations.reviewed AND kb.command_translations.content IS DISTINCT FROM EXCLUDED.content;
$fn$;

${entries.map(([slug, t]) => `SELECT pg_temp.seed_translation(${lit(slug)}, ${json(t)});`).join('\n')}

COMMIT;
`;

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(out, 'utf8');
  } catch {
    // Fichier absent : il n'est pas à jour.
  }
  if (current !== sql) {
    console.error('db/seeds/019_fiches_anglais.sql n’est pas à jour : lancer node infra/scripts/build-translation-seed.mjs');
    process.exit(1);
  }
  console.log(`✓ seed 019 à jour (${entries.length} fiches traduites)`);
} else {
  writeFileSync(out, sql);
  console.log(`✓ db/seeds/019_fiches_anglais.sql (${entries.length} fiches traduites)`);
}
