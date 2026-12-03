-- =============================================================================
-- Marketplace : vente de labs (docs/03 §2.11). Une mise en vente vise un cours OU un lab simulé
-- écrit par la personne (première version publiée par le workflow éditorial).
--  - Un lab en vente garde son énoncé public ; le démarrer (ou reprendre une session) demande un accès.
--  - Un lab exigé par une certification ne se vend pas : la certification reste ouverte à tous.
--  - Un lab acheté ne compte ni dans les catégories ni dans les heures de l'offre : il est payé à part.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE billing.marketplace_products
  ALTER COLUMN course_id DROP NOT NULL,
  ADD COLUMN lab_id uuid UNIQUE REFERENCES labs.lab_templates(id),
  ADD CONSTRAINT marketplace_products_one_target CHECK ((course_id IS NULL) <> (lab_id IS NULL));
