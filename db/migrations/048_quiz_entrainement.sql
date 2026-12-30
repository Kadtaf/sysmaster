-- =============================================================================
-- 048 — Quiz réservés à l'entraînement
-- Pourquoi : un quiz publié alimente aussi les banques d'examen. Celui d'un cours montre sa correction
-- à l'apprenant : ses questions ne doivent pas revenir à l'examen, ni au test de positionnement.
-- Faux par défaut : les quiz existants gardent leur comportement.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE assessment.quizzes
  ADD COLUMN practice_only boolean NOT NULL DEFAULT false;
