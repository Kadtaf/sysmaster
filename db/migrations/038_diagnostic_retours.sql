-- =============================================================================
-- Diagnostic : retour « cette piste a-t-elle résolu ? » (docs/07 « Retours et calibration »).
-- Les colonnes resolved / resolved_cause_code existent depuis 001 ; on ajoute la date du retour,
-- une règle de cohérence et un index pour le rapport de calibration des relecteurs.
-- Le retour n'ajuste jamais le moteur tout seul : le rapport propose, un relecteur décide par une
-- révision de la cause (circuit éditorial habituel, rejouée sur les cas de référence).
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE diagnostic.sessions
  ADD COLUMN feedback_at timestamptz,
  -- Une cause ne se désigne que si le problème est résolu ; pas de retour sans date.
  ADD CONSTRAINT diag_sessions_feedback_coherent CHECK (
    (resolved IS NULL AND resolved_cause_code IS NULL AND feedback_at IS NULL)
    OR (resolved IS NOT NULL AND feedback_at IS NOT NULL AND (resolved OR resolved_cause_code IS NULL))
  );

CREATE INDEX diag_sessions_feedback_idx ON diagnostic.sessions (platform, feedback_at DESC)
  WHERE feedback_at IS NOT NULL;
