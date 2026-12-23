#!/usr/bin/env node
// Génère les seeds des traductions à partir de db/content/en/*.mjs :
//   db/seeds/019_fiches_anglais.sql (fiches commandes)
//   db/seeds/020_cours_anglais.sql  (cours, leçons et parcours)
//   db/seeds/021_diagnostic_anglais.sql (symptômes et causes du moteur de diagnostic)
// Usage : node infra/scripts/build-translation-seed.mjs [--check]
//   --check : échoue si un fichier généré n'est pas à jour (utilisé par la CI).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandTranslations, courseTranslations, pathTranslations, diagnosticTranslations } from '../../db/content/en/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const json = (v) => {
  const s = JSON.stringify(v);
  if (s.includes('$json$')) throw new Error('Le contenu ne doit pas contenir « $json$ »');
  return `$json$${s}$json$::jsonb`;
};
const lit = (s) => `'${String(s).replaceAll("'", "''")}'`;
const sorted = (o) => Object.entries(o).sort(([a], [b]) => a.localeCompare(b));

const header = (what) => `-- =============================================================================
-- FICHIER GÉNÉRÉ par infra/scripts/build-translation-seed.mjs à partir de db/content/en/.
-- Ne pas modifier à la main : modifier db/content/en puis relancer le script.
--
-- ${what}`;

function commandsSeed() {
  const entries = sorted(commandTranslations);
  for (const [slug, t] of entries) if (!t.summary) throw new Error(`${slug} : résumé manquant`);
  const sql = `${header(`${entries.length} fiches commandes traduites en anglais (non relues : reviewed = false).`)}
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
  return { file: '019_fiches_anglais.sql', sql, label: `${entries.length} fiches traduites` };
}

function coursesSeed() {
  const courses = sorted(courseTranslations);
  const paths = sorted(pathTranslations);
  for (const [slug, t] of [...courses, ...paths]) if (!t.title || !t.summary) throw new Error(`${slug} : titre ou résumé manquant`);
  const lessons = courses.reduce((n, [, t]) => n + Object.keys(t.lessons ?? {}).length, 0);
  const sql = `${header(`${courses.length} cours (${lessons} leçons) et ${paths.length} parcours traduits en anglais (non relus : reviewed = false).`)}
-- Rejouable : une traduction relue n'est jamais réécrite ; une traduction non relue est mise à
-- jour si le texte a changé, et retient alors l'empreinte du texte français comme référence.
-- Un cours ou un parcours absent de la base est ignoré.
-- =============================================================================
BEGIN;

CREATE FUNCTION pg_temp.seed_course(p_slug text, p_content jsonb) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO learning.course_translations (course_id, locale, content, source_fingerprint)
  SELECT id, 'en', p_content, learning.course_fingerprint(id) FROM learning.courses WHERE slug = p_slug
  ON CONFLICT (course_id, locale) DO UPDATE
    SET content = EXCLUDED.content, source_fingerprint = EXCLUDED.source_fingerprint
    WHERE NOT learning.course_translations.reviewed AND learning.course_translations.content IS DISTINCT FROM EXCLUDED.content;
$fn$;

CREATE FUNCTION pg_temp.seed_path(p_slug text, p_content jsonb) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO learning.path_translations (path_id, locale, content, source_fingerprint)
  SELECT id, 'en', p_content, learning.path_fingerprint(id) FROM learning.learning_paths WHERE slug = p_slug
  ON CONFLICT (path_id, locale) DO UPDATE
    SET content = EXCLUDED.content, source_fingerprint = EXCLUDED.source_fingerprint
    WHERE NOT learning.path_translations.reviewed AND learning.path_translations.content IS DISTINCT FROM EXCLUDED.content;
$fn$;

${courses.map(([slug, t]) => `SELECT pg_temp.seed_course(${lit(slug)}, ${json(t)});`).join('\n')}

${paths.map(([slug, t]) => `SELECT pg_temp.seed_path(${lit(slug)}, ${json(t)});`).join('\n')}

COMMIT;
`;
  return { file: '020_cours_anglais.sql', sql, label: `${courses.length} cours, ${lessons} leçons, ${paths.length} parcours traduits` };
}

function diagnosticSeed() {
  const symptoms = sorted(diagnosticTranslations.symptoms);
  const causes = sorted(diagnosticTranslations.causes);
  for (const [code, t] of symptoms) if (!t.label) throw new Error(`${code} : libellé manquant`);
  for (const [code, t] of causes) if (!t.label || !t.explanation || !t.actionPlan?.length) throw new Error(`${code} : libellé, explication ou plan manquant`);
  const sql = `${header(`${symptoms.length} symptômes et ${causes.length} causes du diagnostic traduits en anglais (non relus : reviewed = false).`)}
-- Rejouable : une traduction relue n'est jamais réécrite ; une traduction non relue est mise à
-- jour si le texte a changé, et retient alors l'empreinte du texte français comme référence.
-- Un symptôme ou une cause absent de la base est ignoré.
-- =============================================================================
BEGIN;

CREATE FUNCTION pg_temp.seed_symptom(p_code text, p_label text, p_synonyms text[]) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO diagnostic.symptom_translations (symptom_code, locale, label, synonyms, source_fingerprint)
  SELECT code, 'en', p_label, p_synonyms, diagnostic.symptom_fingerprint(code) FROM diagnostic.symptoms WHERE code = p_code
  ON CONFLICT (symptom_code, locale) DO UPDATE
    SET label = EXCLUDED.label, synonyms = EXCLUDED.synonyms, source_fingerprint = EXCLUDED.source_fingerprint
    WHERE NOT diagnostic.symptom_translations.reviewed
      AND (diagnostic.symptom_translations.label, diagnostic.symptom_translations.synonyms) IS DISTINCT FROM (EXCLUDED.label, EXCLUDED.synonyms);
$fn$;

CREATE FUNCTION pg_temp.seed_cause(p_code text, p_content jsonb) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO diagnostic.cause_translations (cause_code, locale, content, source_fingerprint)
  SELECT code, 'en', p_content, diagnostic.cause_fingerprint(code) FROM diagnostic.causes WHERE code = p_code
  ON CONFLICT (cause_code, locale) DO UPDATE
    SET content = EXCLUDED.content, source_fingerprint = EXCLUDED.source_fingerprint
    WHERE NOT diagnostic.cause_translations.reviewed AND diagnostic.cause_translations.content IS DISTINCT FROM EXCLUDED.content;
$fn$;

${symptoms.map(([code, t]) => `SELECT pg_temp.seed_symptom(${lit(code)}, ${lit(t.label)}, ARRAY[${(t.synonyms ?? []).map(lit).join(', ')}]::text[]);`).join('\n')}

${causes.map(([code, t]) => `SELECT pg_temp.seed_cause(${lit(code)}, ${json(t)});`).join('\n')}

COMMIT;
`;
  return { file: '021_diagnostic_anglais.sql', sql, label: `${symptoms.length} symptômes, ${causes.length} causes traduits` };
}

const check = process.argv.includes('--check');
let stale = false;
for (const { file, sql, label } of [commandsSeed(), coursesSeed(), diagnosticSeed()]) {
  const out = join(root, 'db', 'seeds', file);
  if (check) {
    let current = '';
    try {
      current = readFileSync(out, 'utf8');
    } catch {
      // Fichier absent : il n'est pas à jour.
    }
    if (current !== sql) {
      console.error(`db/seeds/${file} n’est pas à jour : lancer node infra/scripts/build-translation-seed.mjs`);
      stale = true;
    } else {
      console.log(`✓ ${file} à jour (${label})`);
    }
  } else {
    writeFileSync(out, sql);
    console.log(`✓ db/seeds/${file} (${label})`);
  }
}
if (stale) process.exit(1);
