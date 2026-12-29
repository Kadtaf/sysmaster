-- =============================================================================
-- Référentiels de compétences des certifications, versionnés.
-- Pourquoi :
--  - un certificat doit dire quelles compétences il atteste, dans la version en vigueur le jour de
--    l'examen : assessment.certificates.framework_version (signée, migration 042) la désigne ;
--  - un référentiel est un brouillon tant qu'une personne ne l'a pas relu et publié ; un brouillon
--    n'est jamais montré au public ni inscrit sur un certificat ;
--  - une version publiée ne change plus : des certificats signés la désignent. Pour la corriger, on
--    publie la version suivante, et l'ancienne reste lisible (retired).
-- Compatibilité : rien n'est réécrit. Les certificats délivrés gardent framework_version NULL.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE assessment.certification_frameworks (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certification_code text NOT NULL REFERENCES assessment.certifications(code),
  version            int NOT NULL CHECK (version > 0),
  -- Désignation inscrite et signée sur les certificats, ex. LINUX-ADMIN@1.
  label              text GENERATED ALWAYS AS (certification_code || '@' || version::text) STORED UNIQUE,
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  content            jsonb NOT NULL CHECK (jsonb_typeof(content->'domains') = 'array'),
  -- Compteur d'enregistrements : on ne publie, ni n'écrase, une version qu'on n'a pas lue.
  revision           int NOT NULL DEFAULT 1,
  updated_by         uuid REFERENCES iam.users(id),   -- NULL : brouillon du dépôt, jamais modifié
  published_by       uuid REFERENCES iam.users(id),
  published_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (certification_code, version),
  CHECK (status = 'draft' OR (published_by IS NOT NULL AND published_at IS NOT NULL))
);
CREATE UNIQUE INDEX certification_frameworks_one_draft_idx ON assessment.certification_frameworks (certification_code) WHERE status = 'draft';
CREATE UNIQUE INDEX certification_frameworks_one_published_idx ON assessment.certification_frameworks (certification_code) WHERE status = 'published';
CREATE TRIGGER certification_frameworks_touch BEFORE UPDATE ON assessment.certification_frameworks
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();

CREATE FUNCTION assessment.protect_published_framework() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Le référentiel % est publié : il ne se supprime pas.', OLD.label;
  END IF;
  IF NEW.content IS DISTINCT FROM OLD.content OR NEW.version <> OLD.version OR NEW.certification_code <> OLD.certification_code
     OR NEW.status = 'draft' OR (OLD.status = 'retired' AND NEW.status <> 'retired') THEN
    RAISE EXCEPTION 'Le référentiel % est publié : il ne change plus, publiez une nouvelle version.', OLD.label;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER certification_frameworks_frozen BEFORE UPDATE OR DELETE ON assessment.certification_frameworks
  FOR EACH ROW WHEN (OLD.status <> 'draft') EXECUTE FUNCTION assessment.protect_published_framework();

-- Version en vigueur à l'ouverture de l'examen : c'est elle que le certificat attestera, même si une
-- autre est publiée pendant l'épreuve.
ALTER TABLE assessment.exam_sessions ADD COLUMN framework_version text REFERENCES assessment.certification_frameworks(label);
