-- =============================================================================
-- Fiches commandes traduites (docs/05, internationalisation).
-- La fiche française reste la référence : c'est elle qui passe la relecture éditoriale (P-1).
-- Une traduction ne reprend que les textes ; la commande, les options, le code des exemples,
-- les messages d'erreur et le niveau de risque restent ceux de la fiche française.
-- reviewed : relue par une personne du métier. source_updated_at : date de la version
-- française traduite ; si la fiche française a changé depuis, l'API le signale (traduction
-- à reprendre) et montre la version anglaise de ce qui correspond encore.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE kb.command_translations (
  command_id        uuid NOT NULL REFERENCES kb.commands(id) ON DELETE CASCADE,
  locale            text NOT NULL CHECK (locale IN ('en')),
  -- { summary, history, internals, syntax, why, whenToUse, context, bestPractices[],
  --   commonErrors[{error?, cause, fix}], risks[], parameters[], examples[{title, explanation}],
  --   alternatives{slug: note} } ; parameters : texte, ou [option traduite, texte].
  content           jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND content ? 'summary'),
  reviewed          boolean NOT NULL DEFAULT false,
  source_updated_at timestamptz NOT NULL,
  search_vector     tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(content->>'summary', '')), 'B') ||
    setweight(to_tsvector('english', coalesce(content->>'why', '')), 'C') ||
    setweight(to_tsvector('english', coalesce(content->>'whenToUse', '')), 'C')) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (command_id, locale)
);
CREATE INDEX command_translations_search_idx ON kb.command_translations USING gin (search_vector);
CREATE TRIGGER command_translations_touch BEFORE UPDATE ON kb.command_translations
  FOR EACH ROW EXECUTE FUNCTION platform.touch_updated_at();
