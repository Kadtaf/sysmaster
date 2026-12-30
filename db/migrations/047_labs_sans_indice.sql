-- =============================================================================
-- Certifications : exiger des labs réussis SANS INDICE.
-- Pourquoi :
--  - un lab compte dès qu'il est réussi, même après avoir ouvert tous ses indices, dont le dernier
--    donne presque les commandes : pour une certification Expert, cela ne prouve pas la compétence ;
--  - la règle est propre à chaque certification : les autres gardent leurs conditions.
-- Compatibilité : désactivée par défaut. Aucun certificat délivré ni aucun lab réussi n'est modifié ;
-- le seed 008 l'active pour LINUX-EXPERT et SYSMASTER-EXPERT.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE assessment.certifications
  ADD COLUMN labs_without_hints boolean NOT NULL DEFAULT false;
