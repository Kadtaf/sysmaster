-- =============================================================================
-- Labs sur machine réelle rédigés dans le back-office.
-- La démarche de référence d'un lab simulé vit dans `simulation` ; celle d'un lab sur machine
-- réelle (rejouée sur une vraie machine avant publication) a besoin de sa propre colonne.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE labs.lab_templates ADD COLUMN walkthrough text[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN labs.lab_templates.walkthrough IS
  'Labs sur machine réelle : commandes qui réparent la machine, rejouées avant publication (labs simulés : simulation->walkthrough).';
