-- =============================================================================
-- Marketplace : packs d'exercices (docs/03 §2.11). Une mise en vente vise un cours, un lab OU un quiz
-- d'entraînement écrit par la personne (première version publiée par le workflow éditorial).
--  - Un pack en vente montre sa première question en aperçu (corrigée) ; les autres demandent un accès.
--  - Un quiz relié à une fiche de commande ne se vend pas : il accompagne la documentation, ouverte à tous.
--  - Les questions d'un pack en vente sortent des banques d'examen et du test de positionnement : elles
--    appartiennent à leur auteur, et un acheteur qui connaît leurs corrections ne doit pas les retrouver à l'examen.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE billing.marketplace_products
  ADD COLUMN quiz_id uuid UNIQUE REFERENCES assessment.quizzes(id),
  DROP CONSTRAINT marketplace_products_one_target,
  ADD CONSTRAINT marketplace_products_one_target CHECK (num_nonnulls(course_id, lab_id, quiz_id) = 1);
