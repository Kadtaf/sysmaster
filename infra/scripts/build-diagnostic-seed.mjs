#!/usr/bin/env node
// Génère db/seeds/018_diagnostic_linux_docker.sql à partir de db/content/diagnostic-*.mjs.
// --check : échoue si le fichier n'est pas à jour (CI).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as docker from '../../db/content/diagnostic-docker.mjs';
import * as linux from '../../db/content/diagnostic-linux.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'db', 'seeds', '018_diagnostic_linux_docker.sql');

const sets = [
  { platform: 'linux', ...linux },
  { platform: 'docker', ...docker },
];

const json = (v) => {
  const s = JSON.stringify(v);
  if (s.includes('$json$')) throw new Error('Le contenu ne doit pas contenir « $json$ »');
  return `$json$${s}$json$::jsonb`;
};

// Vérifications de forme : les règles de fond (CauseContentSchema, causeIssues, cas de référence)
// sont jouées par apps/api/test/diagnostic-contenu.spec.ts sur le fichier généré.
for (const set of sets) {
  const symptomCodes = new Set(set.symptoms.map((s) => s.code));
  for (const c of set.causes) {
    if (c.platform !== set.platform) throw new Error(`${c.code} : plateforme ${c.platform} dans le lot ${set.platform}`);
    for (const r of c.rules) if (!symptomCodes.has(r.symptom)) throw new Error(`${c.code} : symptôme inconnu ${r.symptom}`);
  }
  for (const rc of set.referenceCases) {
    if (!set.causes.some((c) => c.code === rc.expectedCause)) throw new Error(`${rc.name} : cause attendue inconnue ${rc.expectedCause}`);
  }
}

const symptoms = sets.flatMap((s) => s.symptoms.map((x) => ({ ...x, platform: s.platform })));
const causes = sets.flatMap((s) => s.causes);
const cases = sets.flatMap((s) => s.referenceCases);

const sql = `-- =============================================================================
-- FICHIER GÉNÉRÉ par infra/scripts/build-diagnostic-seed.mjs à partir de db/content/diagnostic-*.mjs.
-- Ne pas modifier à la main : modifier db/content puis relancer le script.
--
-- Moteur de déduction pour Linux et Docker : ${symptoms.length} symptômes, ${causes.length} causes, ${cases.length} cas de référence.
-- Rejouable : une cause déjà présente (même code) n'est jamais réécrite, ni ses règles ni ses motifs,
-- pour ne pas écraser une modification faite et relue dans le back-office.
-- =============================================================================
BEGIN;

INSERT INTO diagnostic.symptoms (code, label, platform, synonyms)
SELECT s->>'code', s->>'label', (s->>'platform')::platform.os_platform, ARRAY(SELECT jsonb_array_elements_text(s->'synonyms'))
  FROM jsonb_array_elements(${json(symptoms)}) AS t(s)
ON CONFLICT (code) DO NOTHING;

CREATE FUNCTION pg_temp.seed_cause(c jsonb) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM diagnostic.causes WHERE code = c->>'code') THEN RETURN; END IF;
  INSERT INTO diagnostic.causes (code, label, platform, prior, explanation, action_plan)
  VALUES (c->>'code', c->>'label', (c->>'platform')::platform.os_platform, (c->>'prior')::numeric, c->>'explanation',
          (SELECT coalesce(jsonb_agg(CASE WHEN s->>'commandSlug' IS NULL THEN s - 'commandSlug'
                                          ELSE (s - 'commandSlug') || jsonb_build_object('command_slug', s->>'commandSlug') END
                                     ORDER BY i), '[]'::jsonb)
             FROM jsonb_array_elements(c->'actionPlan') WITH ORDINALITY AS a(s, i)));
  INSERT INTO diagnostic.rules (symptom_code, cause_code, likelihood, rationale)
  SELECT r->>'symptom', c->>'code', (r->>'likelihood')::numeric, r->>'rationale'
    FROM jsonb_array_elements(c->'rules') AS t(r)
  ON CONFLICT (symptom_code, cause_code) DO NOTHING;
  INSERT INTO diagnostic.evidence_patterns (name, source, pattern, cause_code, boost)
  SELECT p->>'name', p->>'source', p->>'pattern', c->>'code', (p->>'boost')::numeric
    FROM jsonb_array_elements(c->'evidencePatterns') AS t(p)
  ON CONFLICT (name) DO NOTHING;
END
$fn$;

${causes.map((c) => `SELECT pg_temp.seed_cause(${json(c)});`).join('\n\n')}

-- Cas de référence : rejoués à chaque modification relue d'une cause (back-office).
INSERT INTO diagnostic.reference_cases (name, platform, description, symptoms, evidence, expected_cause)
SELECT r->>'name', (r->>'platform')::platform.os_platform, r->>'description',
       ARRAY(SELECT jsonb_array_elements_text(r->'symptoms')), r->>'evidence', r->>'expectedCause'
  FROM jsonb_array_elements(${json(cases)}) AS t(r)
ON CONFLICT (name) DO NOTHING;

COMMIT;
`;

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(out, 'utf8');
  } catch {
    /* absent */
  }
  if (current !== sql) {
    console.error('db/seeds/018_diagnostic_linux_docker.sql n’est pas à jour : lancez node infra/scripts/build-diagnostic-seed.mjs');
    process.exit(1);
  }
  console.log('✓ seed du diagnostic Linux et Docker à jour');
} else {
  writeFileSync(out, sql);
  console.log(`✓ ${out} : ${symptoms.length} symptômes, ${causes.length} causes, ${cases.length} cas de référence`);
}
