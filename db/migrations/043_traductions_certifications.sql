-- =============================================================================
-- Certifications traduites (certificats PDF en français et en anglais, docs/05).
-- La certification française reste la référence. Une traduction ne reprend que les textes :
-- le code, le niveau, les labs, les seuils et les certificats délivrés ne changent pas.
-- title NULL : l'intitulé est le même dans cette langue (les intitulés actuels sont déjà en
-- anglais). reviewed : traduction relue par une personne du métier.
-- Pour ajouter une langue (de, es, it, pt), élargir la contrainte locale.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE assessment.certification_translations (
  certification_code text NOT NULL REFERENCES assessment.certifications(code) ON DELETE CASCADE,
  locale             text NOT NULL CHECK (locale IN ('en')),
  title              text CHECK (title IS NULL OR length(btrim(title)) > 0),
  description        text NOT NULL CHECK (length(btrim(description)) > 0),
  reviewed           boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (certification_code, locale)
);
CREATE TRIGGER certification_translations_touch BEFORE UPDATE ON assessment.certification_translations
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();
