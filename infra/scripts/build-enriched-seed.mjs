#!/usr/bin/env node
// Génère db/seeds/024_cours_enrichis.sql à partir de db/content/enrichis/.
// Usage : node infra/scripts/build-enriched-seed.mjs [--check]
//   --check : échoue si le fichier généré n'est pas à jour (utilisé par la CI).
//
// Les cours existent déjà en ligne : on dépose une RÉVISION en relecture, jamais une publication.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { courses, paths, quizzes } from '../../db/content/enrichis/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'db', 'seeds', '024_cours_enrichis.sql');

const json = (v) => {
  const s = JSON.stringify(v);
  if (s.includes('$json$')) throw new Error('Le contenu ne doit pas contenir « $json$ »');
  return `$json$${s}$json$::jsonb`;
};
const lit = (s) => (s === null ? 'NULL' : `'${String(s).replaceAll("'", "''")}'`);
/** Identifiant stable, déduit du type et de l'adresse du contenu. */
const uuid = (kind, slug) => {
  const h = createHash('sha256').update(`cours-enrichis/${kind}/${slug}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
for (const x of [...courses, ...paths]) if (!/^[0-9a-f]{32}$/.test(x.base)) throw new Error(`${x.content.slug} : empreinte du texte actuel manquante`);

// Ordre de relecture conseillé : les quiz que les leçons citent, les cours, puis les parcours.
const drafts = [
  ...quizzes.map((content) => ({ kind: 'quiz', base: null, content })),
  ...courses.map((c) => ({ kind: 'course', ...c })),
  ...paths.map((p) => ({ kind: 'path', ...p })),
];

const sql = `-- =============================================================================
-- FICHIER GÉNÉRÉ par infra/scripts/build-enriched-seed.mjs à partir de db/content/enrichis/.
-- Ne pas modifier à la main : modifier db/content/enrichis puis relancer le script.
--
-- Cours déjà en ligne, réécrits en plus complet : ${courses.length} cours, ${quizzes.length} quiz d'entraînement et ${paths.length} parcours,
-- déposés EN RELECTURE. Le texte en ligne ne change qu'après l'approbation d'une personne (/editorial).
-- Rejouable. Rien n'est proposé si le contenu en ligne a changé depuis la rédaction, ou si une autre
-- révision est ouverte : un avertissement (WARNING) le signale, et le travail en ligne n'est pas écrasé.
-- =============================================================================
BEGIN;

-- Auteur technique des brouillons, partagé avec le seed 023 : compte suspendu, sans mot de passe.
INSERT INTO iam.users (id, email, display_name, username, status)
VALUES ('00000000-0000-4000-8000-0000000000a1', 'brouillons@sysmaster.invalid', 'Brouillons SysMaster (rédigés avec une IA)', 'brouillons-sysmaster', 'suspended')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION pg_temp.seed_revision(p_id uuid, p_kind text, p_base text, p_base_hours int, p_content jsonb) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  bot constant uuid := '00000000-0000-4000-8000-0000000000a1';
  cur record;
  target uuid;
  intact boolean;
BEGIN
  SELECT status::text AS status, content INTO cur FROM editorial.revisions WHERE id = p_id;
  -- Déjà publiée ou retirée par une personne : sa décision est définitive.
  IF FOUND AND cur.status NOT IN ('in_review', 'changes_requested') THEN RETURN; END IF;

  IF p_kind = 'quiz' THEN
    IF cur IS NULL AND EXISTS (SELECT 1 FROM assessment.quizzes WHERE slug = p_content->>'slug') THEN RETURN; END IF;
  ELSE
    IF p_kind = 'course' THEN
      SELECT id, learning.course_fingerprint(id) = p_base INTO target, intact
        FROM learning.courses WHERE slug = p_content->>'slug' AND status = 'published';
    ELSE
      SELECT p.id, learning.path_fingerprint(p.id) = p_base AND p.est_hours IS NOT DISTINCT FROM p_base_hours
                   AND ARRAY(SELECT c.slug FROM learning.path_courses pc JOIN learning.courses c ON c.id = pc.course_id
                              WHERE pc.path_id = p.id ORDER BY pc.position) = ARRAY(SELECT jsonb_array_elements_text(p_content->'courses'))
        INTO target, intact
        FROM learning.learning_paths p WHERE p.slug = p_content->>'slug' AND p.status = 'published';
    END IF;
    IF target IS NULL THEN RETURN; END IF; -- pas en ligne ici : rien à enrichir
    IF NOT intact THEN
      RAISE WARNING '% « % » : modifié en ligne depuis la rédaction, version enrichie non proposée (à reprendre à la main).', p_kind, p_content->>'slug';
      RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM editorial.revisions
                WHERE id <> p_id AND status IN ('draft', 'in_review', 'changes_requested')
                  AND ((p_kind = 'course' AND course_id = target) OR (p_kind = 'path' AND path_id = target))) THEN
      RAISE WARNING '% « % » : une autre révision est ouverte, version enrichie non proposée.', p_kind, p_content->>'slug';
      RETURN;
    END IF;
  END IF;

  IF cur IS NULL THEN
    INSERT INTO editorial.revisions (id, kind, course_id, path_id, is_new, content, status, author_id, submitted_at)
    VALUES (p_id, p_kind, CASE WHEN p_kind = 'course' THEN target END, CASE WHEN p_kind = 'path' THEN target END,
            p_kind = 'quiz', p_content, 'in_review', bot, now());
    INSERT INTO editorial.revision_events (revision_id, actor_id, action) VALUES (p_id, bot, 'created'), (p_id, bot, 'submitted');
  ELSIF cur.content IS DISTINCT FROM p_content THEN
    UPDATE editorial.revisions SET content = p_content, status = 'in_review', submitted_at = now() WHERE id = p_id;
    INSERT INTO editorial.revision_events (revision_id, actor_id, action, comment) VALUES (p_id, bot, 'submitted', 'Nouvelle version du brouillon.');
  END IF;
END
$fn$;

${drafts.map((d) => `SELECT pg_temp.seed_revision(${lit(uuid(d.kind, d.content.slug))}, ${lit(d.kind)}, ${lit(d.base)}, ${d.baseHours ?? 'NULL'}, ${json(d.content)});`).join('\n\n')}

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
    console.error('db/seeds/024_cours_enrichis.sql n’est pas à jour : lancez node infra/scripts/build-enriched-seed.mjs');
    process.exit(1);
  }
  console.log('✓ seed des cours enrichis à jour');
} else {
  writeFileSync(out, sql);
  for (const { content: c } of courses) {
    for (const l of c.modules.flatMap((m) => m.lessons)) console.log(`  ${c.slug}/${l.slug} : ${l.contentMd.split(/\s+/).length} mots, ${l.estMinutes} min`);
  }
  console.log(`✓ ${courses.length} cours, ${quizzes.length} quiz, ${paths.map((p) => `${p.content.slug} ${p.content.estHours} h`).join(', ')}, en relecture`);
}
