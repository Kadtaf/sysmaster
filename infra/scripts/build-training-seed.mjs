#!/usr/bin/env node
// Génère db/seeds/023_formation_ingenieur.sql à partir de db/content/ingenieur/.
// Usage : node infra/scripts/build-training-seed.mjs [--check]
//   --check : échoue si le fichier généré n'est pas à jour (utilisé par la CI).
//
// Contrairement au seed 006, rien n'est publié : chaque contenu devient une révision « en relecture »,
// qu'un relecteur ou un administrateur approuve, ou renvoie, dans /editorial.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { courses, labs, path, quizzes, skills } from '../../db/content/ingenieur/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'db', 'seeds', '023_formation_ingenieur.sql');

const json = (v) => {
  const s = JSON.stringify(v);
  if (s.includes('$json$')) throw new Error('Le contenu ne doit pas contenir « $json$ »');
  return `$json$${s}$json$::jsonb`;
};
const lit = (s) => `'${String(s).replaceAll("'", "''")}'`;
/** Identifiant stable, déduit du type et de l'adresse du contenu. */
const uuid = (kind, slug) => {
  const h = createHash('sha256').update(`formation-ingenieur/${kind}/${slug}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const labContent = (l) => ({ runtime: 'simulation', ...l });
// Ordre de relecture conseillé : les labs et les quiz que les leçons citent, les cours, puis le parcours.
const drafts = [
  ...labs.map((l) => ['lab', labContent(l)]),
  ...quizzes.map((q) => ['quiz', q]),
  ...courses.map((c) => ['course', c]),
  ['path', path],
];

const sql = `-- =============================================================================
-- FICHIER GÉNÉRÉ par infra/scripts/build-training-seed.mjs à partir de db/content/ingenieur/.
-- Ne pas modifier à la main : modifier db/content/ingenieur puis relancer le script.
--
-- Formation « ${path.title} » : ${courses.length} cours, ${quizzes.length} quiz, ${labs.length} labs et le parcours,
-- déposés EN RELECTURE. Rien n'est public avant l'approbation d'une personne (/editorial).
-- Rejouable : un contenu déjà publié, retiré ou en cours de réécriture n'est jamais touché ; un
-- brouillon encore en relecture suit le dépôt ; un brouillon renvoyé revient en relecture si son texte a changé.
-- =============================================================================
BEGIN;

-- Auteur technique des brouillons : aucun mot de passe, aucune identité externe, compte suspendu.
-- La règle des quatre yeux s'applique donc : c'est toujours une autre personne qui approuve.
INSERT INTO iam.users (id, email, display_name, username, status)
VALUES ('00000000-0000-4000-8000-0000000000a1', 'brouillons@sysmaster.invalid', 'Brouillons SysMaster (rédigés avec une IA)', 'brouillons-sysmaster', 'suspended')
ON CONFLICT DO NOTHING;

INSERT INTO skills.skills (code, name, platform) VALUES
${skills.map((s) => `  (${lit(s.code)}, ${lit(s.name)}, ${lit(s.platform)})`).join(',\n')}
ON CONFLICT (code) DO NOTHING;
INSERT INTO skills.prerequisites (skill_id, requires_skill)
SELECT s.id, r.id FROM (VALUES
${skills.flatMap((s) => s.requires.map((r) => `  (${lit(s.code)}, ${lit(r)})`)).join(',\n')}
) AS e(skill, requires) JOIN skills.skills s ON s.code = e.skill JOIN skills.skills r ON r.code = e.requires
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION pg_temp.seed_draft(p_id uuid, p_kind text, p_content jsonb) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  bot constant uuid := '00000000-0000-4000-8000-0000000000a1';
  cur record;
BEGIN
  SELECT status::text AS status, content INTO cur FROM editorial.revisions WHERE id = p_id;
  IF NOT FOUND THEN
    -- Même adresse déjà prise par un contenu en ligne : on ne propose pas de doublon.
    IF EXISTS (SELECT 1 FROM learning.courses WHERE p_kind = 'course' AND slug = p_content->>'slug')
       OR EXISTS (SELECT 1 FROM learning.learning_paths WHERE p_kind = 'path' AND slug = p_content->>'slug')
       OR EXISTS (SELECT 1 FROM assessment.quizzes WHERE p_kind = 'quiz' AND slug = p_content->>'slug')
       OR EXISTS (SELECT 1 FROM labs.lab_templates WHERE p_kind = 'lab' AND slug = p_content->>'slug') THEN RETURN; END IF;
    INSERT INTO editorial.revisions (id, kind, is_new, content, status, author_id, submitted_at)
    VALUES (p_id, p_kind, true, p_content, 'in_review', bot, now());
    INSERT INTO editorial.revision_events (revision_id, actor_id, action) VALUES (p_id, bot, 'created'), (p_id, bot, 'submitted');
  ELSIF cur.content IS DISTINCT FROM p_content AND cur.status IN ('in_review', 'changes_requested') THEN
    UPDATE editorial.revisions SET content = p_content, status = 'in_review', submitted_at = now() WHERE id = p_id;
    INSERT INTO editorial.revision_events (revision_id, actor_id, action, comment) VALUES (p_id, bot, 'submitted', 'Nouvelle version du brouillon.');
  END IF;
END
$fn$;

${drafts.map(([kind, c]) => `SELECT pg_temp.seed_draft(${lit(uuid(kind, c.slug))}, ${lit(kind)}, ${json(c)});`).join('\n\n')}

COMMIT;
`;

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(out, 'utf8').replaceAll('\r\n', '\n');
  } catch {
    /* absent */
  }
  if (current !== sql) {
    console.error('db/seeds/023_formation_ingenieur.sql n’est pas à jour : lancez node infra/scripts/build-training-seed.mjs');
    process.exit(1);
  }
  console.log('✓ seed de la formation à jour');
} else {
  writeFileSync(out, sql);
  for (const c of courses) {
    const lessons = c.modules.flatMap((m) => m.lessons);
    console.log(`  ${c.slug} : ${lessons.length} leçons, ${lessons.reduce((n, l) => n + l.estMinutes, 0)} min`);
  }
  console.log(`✓ ${courses.length} cours, ${quizzes.length} quiz, ${labs.length} labs, parcours de ${path.estHours} h, en relecture`);
}
