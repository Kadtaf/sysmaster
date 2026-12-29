#!/usr/bin/env node
// Génère db/seeds/022_referentiels_certifications.sql à partir de db/content/certification-frameworks.mjs.
// Usage : node infra/scripts/build-framework-seed.mjs [--check]
//   --check : échoue si le fichier généré n'est pas à jour (utilisé par la CI).
// Refuse un référentiel qui ne décrit pas ce que l'examen et les labs évaluent réellement.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { banks, exams } from '../../db/content/exam-banks.mjs';
import { frameworks } from '../../db/content/certification-frameworks.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'db', 'seeds', '022_referentiels_certifications.sql');

/** Labs exigés par certification, lus dans le seed 008 (leur seule source). */
const requiredLabs = {};
const seed008 = readFileSync(join(root, 'db', 'seeds', '008_certifications.sql'), 'utf8');
for (const [, labs, code] of seed008.matchAll(/required_labs = ARRAY\[([^\]]*)\] WHERE code = '([A-Z-]+)'/g)) {
  requiredLabs[code] = [...labs.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

const errors = [];
const content = {};
for (const code of new Set([...Object.keys(exams), ...Object.keys(frameworks)])) {
  const fail = (m) => errors.push(`${code} : ${m}`);
  const exam = exams[code];
  const domains = frameworks[code];
  if (!exam || !domains) {
    fail(exam ? 'aucun référentiel' : 'certification inconnue de exam-banks.mjs');
    continue;
  }
  const pool = new Set(
    exam.platforms.flatMap((p) => banks[p]).filter((x) => !exam.difficulties?.length || exam.difficulties.includes(x.difficulty)).map((x) => x.key),
  );
  const labs = new Set(requiredLabs[code] ?? []);
  const usedQuestions = new Set();
  const usedLabs = new Set();
  const codes = new Set();
  content[code] = {
    domains: domains.map((dom) => {
      if (!/^[A-Z]{3}$/.test(dom.code) || codes.has(dom.code)) fail(`code de domaine invalide ou en double « ${dom.code} »`);
      codes.add(dom.code);
      return {
        code: dom.code,
        title: { fr: dom.fr, en: dom.en },
        skills: dom.skills.map((s, i) => {
          const skill = `${dom.code}-${i + 1}`;
          if (!s.fr?.trim() || !s.en?.trim()) fail(`${skill} : énoncé manquant`);
          if (s.questions.length + s.labs.length === 0) fail(`${skill} : aucune preuve (question ou lab)`);
          for (const k of s.questions) {
            if (!pool.has(k)) fail(`${skill} : ${k} n'est pas tirée par cet examen`);
            if (usedQuestions.has(k)) fail(`${skill} : ${k} est déjà rattachée à une autre compétence`);
            usedQuestions.add(k);
          }
          for (const l of s.labs) {
            if (!labs.has(l)) fail(`${skill} : ${l} n'est pas un lab exigé`);
            usedLabs.add(l);
          }
          return { code: skill, statement: { fr: s.fr, en: s.en }, exam: s.questions.length > 0, labs: s.labs };
        }),
      };
    }),
  };
  const orphans = [...pool].filter((k) => !usedQuestions.has(k));
  if (orphans.length) fail(`questions sans compétence : ${orphans.join(', ')}`);
  const missing = [...labs].filter((l) => !usedLabs.has(l));
  if (missing.length) fail(`labs exigés sans compétence : ${missing.join(', ')}`);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const json = (v) => {
  const s = JSON.stringify(v);
  if (s.includes('$f$')) throw new Error('Le contenu ne doit pas contenir « $f$ »');
  return `$f$${s}$f$::jsonb`;
};
const entries = Object.entries(content);
const skills = entries.reduce((n, [, c]) => n + c.domains.reduce((m, x) => m + x.skills.length, 0), 0);
const sql = `-- =============================================================================
-- FICHIER GÉNÉRÉ par infra/scripts/build-framework-seed.mjs à partir de
-- db/content/certification-frameworks.mjs. Ne pas modifier à la main.
--
-- ${entries.length} référentiels de compétences, ${skills} compétences, en BROUILLON : rien n'est publié. Une personne
-- du métier les relit et les publie depuis /admin/certifications. Rejouable : seul un brouillon v1
-- que personne n'a modifié est réécrit ; un référentiel relu ou publié ne l'est jamais.
-- =============================================================================
INSERT INTO assessment.certification_frameworks (certification_code, version, status, content)
SELECT v.code, 1, 'draft', v.content
  FROM (VALUES
${entries.map(([code, c]) => `    ('${code}', ${json(c)})`).join(',\n')}
  ) AS v(code, content)
  JOIN assessment.certifications c ON c.code = v.code
ON CONFLICT (certification_code, version) DO UPDATE SET content = EXCLUDED.content, revision = assessment.certification_frameworks.revision + 1
  WHERE assessment.certification_frameworks.status = 'draft'
    AND assessment.certification_frameworks.updated_by IS NULL
    AND assessment.certification_frameworks.content <> EXCLUDED.content;
`;

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(out, 'utf8');
  } catch {
    /* absent */
  }
  if (current !== sql) {
    console.error('db/seeds/022_referentiels_certifications.sql n’est pas à jour : lancez node infra/scripts/build-framework-seed.mjs');
    process.exit(1);
  }
  console.log('✓ seed des référentiels à jour');
} else {
  writeFileSync(out, sql);
  console.log(`✓ ${out} : ${entries.length} référentiels, ${skills} compétences`);
}
