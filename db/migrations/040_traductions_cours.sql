-- =============================================================================
-- Cours, leçons et parcours traduits (docs/05, internationalisation).
-- Comme pour les fiches (039), la version française reste la référence : c'est elle
-- qui passe la relecture éditoriale (P-1). Une traduction ne reprend que les textes
-- (titres, résumés, objectifs, contenu des leçons) ; slugs, ordre, type de leçon,
-- durée, compétences, labs et quiz restent ceux du cours français.
-- Les cours n'ont pas de date de modification tenue à jour : l'empreinte du texte
-- français traduit (source_fingerprint) permet de signaler une traduction à reprendre.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

-- Empreinte du texte d'un cours : titre, résumé, modules et leçons, dans l'ordre.
CREATE FUNCTION learning.course_fingerprint(p_course uuid) RETURNS text
LANGUAGE sql STABLE AS $fn$
  SELECT md5(co.title || chr(31) || co.summary || chr(31) || coalesce((
           SELECT string_agg(m.title || chr(30) || coalesce((
                    SELECT string_agg(l.slug || chr(29) || l.title || chr(29) || array_to_string(l.objectives, chr(28))
                                      || chr(29) || coalesce(l.content_md, ''), chr(30) ORDER BY l.position)
                      FROM learning.lessons l WHERE l.module_id = m.id), ''), chr(31) ORDER BY m.position)
             FROM learning.modules m WHERE m.course_id = co.id), ''))
    FROM learning.courses co WHERE co.id = p_course
$fn$;

CREATE FUNCTION learning.path_fingerprint(p_path uuid) RETURNS text
LANGUAGE sql STABLE AS $fn$
  SELECT md5(p.title || chr(31) || p.summary || chr(31) || coalesce(c.name, ''))
    FROM learning.learning_paths p LEFT JOIN learning.careers c ON c.code = p.career_code
   WHERE p.id = p_path
$fn$;

CREATE TABLE learning.course_translations (
  course_id          uuid NOT NULL REFERENCES learning.courses(id) ON DELETE CASCADE,
  locale             text NOT NULL CHECK (locale IN ('en')),
  -- { title, summary, modules[] (titres, dans l'ordre), lessons{slug: {title, objectives[], contentMd}} }
  content            jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND content ? 'title' AND content ? 'summary'),
  reviewed           boolean NOT NULL DEFAULT false,
  source_fingerprint text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, locale)
);
CREATE TRIGGER course_translations_touch BEFORE UPDATE ON learning.course_translations
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();

CREATE TABLE learning.path_translations (
  path_id            uuid NOT NULL REFERENCES learning.learning_paths(id) ON DELETE CASCADE,
  locale             text NOT NULL CHECK (locale IN ('en')),
  -- { title, summary, career }
  content            jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND content ? 'title' AND content ? 'summary'),
  reviewed           boolean NOT NULL DEFAULT false,
  source_fingerprint text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (path_id, locale)
);
CREATE TRIGGER path_translations_touch BEFORE UPDATE ON learning.path_translations
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();
