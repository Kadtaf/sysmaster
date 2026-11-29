-- Test de positionnement (docs/03 §2.2) : quelques questions relues par niveau, dans un domaine,
-- pour estimer le niveau acquis et recommander parcours, cours et certification. Les réponses de
-- la personne et son résultat sont gardés tant que le compte existe (export et effacement RGPD).
CREATE TABLE IF NOT EXISTS assessment.placement_tests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES iam.users(id) ON DELETE CASCADE,
  platform     platform.os_platform NOT NULL,
  question_ids uuid[] NOT NULL,
  started_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  submitted_at timestamptz,
  answers      jsonb NOT NULL DEFAULT '{}',
  -- Niveau estimé (NULL : on part du début) et détail par niveau, calculés à la soumission.
  level        platform.difficulty,
  by_level     jsonb NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS placement_tests_user_idx ON assessment.placement_tests (user_id, started_at DESC);
