-- =============================================================================
-- Connaissances du moteur de diagnostic traduites (docs/05, internationalisation).
-- La version française reste la référence : c'est elle que relisent les experts et que
-- recalibre la page de calibration. Une traduction ne reprend que les textes montrés à la
-- personne (libellés, explication, étapes du plan d'action et leur raison, justification des
-- règles, nom des indices trouvés dans le journal) ; codes, probabilités, risques et motifs
-- restent ceux de la cause française.
-- Une traduction dont l'empreinte ne correspond plus au texte français n'est pas servie :
-- le plan d'action d'un diagnostic doit toujours être celui que les experts ont relu.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE FUNCTION diagnostic.cause_fingerprint(p_code text) RETURNS text
LANGUAGE sql STABLE AS $fn$
  SELECT md5(c.label || chr(31) || c.explanation
             || chr(31) || coalesce((SELECT string_agg(coalesce(s->>'step', '') || chr(29) || coalesce(s->>'why', ''), chr(30) ORDER BY o)
                                       FROM jsonb_array_elements(c.action_plan) WITH ORDINALITY AS a(s, o)), '')
             || chr(31) || coalesce((SELECT string_agg(r.symptom_code || chr(29) || r.rationale, chr(30) ORDER BY r.symptom_code)
                                       FROM diagnostic.rules r WHERE r.cause_code = c.code), '')
             || chr(31) || coalesce((SELECT string_agg(p.name, chr(30) ORDER BY p.name)
                                       FROM diagnostic.evidence_patterns p WHERE p.cause_code = c.code), ''))
    FROM diagnostic.causes c WHERE c.code = p_code
$fn$;

CREATE FUNCTION diagnostic.symptom_fingerprint(p_code text) RETURNS text
LANGUAGE sql STABLE AS $fn$
  SELECT md5(label) FROM diagnostic.symptoms WHERE code = p_code
$fn$;

CREATE TABLE diagnostic.cause_translations (
  cause_code         text NOT NULL REFERENCES diagnostic.causes(code) ON UPDATE CASCADE ON DELETE CASCADE,
  locale             text NOT NULL CHECK (locale IN ('en')),
  -- { label, explanation, actionPlan[{step, why}] (même ordre), rules{symptôme: justification}, evidence{nom français: nom traduit} }
  content            jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND content ? 'label' AND content ? 'explanation'),
  reviewed           boolean NOT NULL DEFAULT false,
  source_fingerprint text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cause_code, locale)
);
CREATE TRIGGER cause_translations_touch BEFORE UPDATE ON diagnostic.cause_translations
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();

CREATE TABLE diagnostic.symptom_translations (
  symptom_code       text NOT NULL REFERENCES diagnostic.symptoms(code) ON UPDATE CASCADE ON DELETE CASCADE,
  locale             text NOT NULL CHECK (locale IN ('en')),
  label              text NOT NULL,
  -- Mots de la langue pour reconnaître le symptôme dans une description ; s'ajoutent aux synonymes français.
  synonyms           text[] NOT NULL DEFAULT '{}',
  reviewed           boolean NOT NULL DEFAULT false,
  source_fingerprint text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (symptom_code, locale)
);
CREATE TRIGGER symptom_translations_touch BEFORE UPDATE ON diagnostic.symptom_translations
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();
