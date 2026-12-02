-- =============================================================================
-- Recherche de fiches : le champ « quand l'utiliser » entre dans l'index plein texte.
-- Pourquoi : les apprenants décrivent un symptôme (« le disque est plein », « nginx ne démarre
-- plus »), et c'est ce champ qui le décrit, pas le nom ni le résumé de la commande. Avec 150 fiches,
-- l'assistant ne retrouvait plus la bonne fiche dans 7 cas sur 18 du jeu de référence
-- (services/ai/evals/golden/assistant.toml) ; avec ce champ, 5 sur 18.
-- Comment : même colonne générée qu'en 007, plus when_to_use au poids C (comme « pourquoi »).
-- Limite connue : la recherche reste lexicale ; une recherche sémantique des fiches est l'étape suivante.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE kb.commands DROP COLUMN search_vector;
ALTER TABLE kb.commands ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (
  setweight(to_tsvector('kb.simple_fr', coalesce(name, '')), 'A') ||
  setweight(to_tsvector('kb.fr', coalesce(summary, '')), 'B') ||
  setweight(to_tsvector('kb.fr', coalesce(why, '')), 'C') ||
  setweight(to_tsvector('kb.fr', coalesce(when_to_use, '')), 'C')) STORED;
CREATE INDEX commands_search_idx ON kb.commands USING gin (search_vector);
