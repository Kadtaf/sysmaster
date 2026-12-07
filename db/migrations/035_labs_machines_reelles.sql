-- =============================================================================
-- Labs sur machine réelle (runtime « container », docs/01 §9) : un pod isolé par session.
--  - L'image est un nom logique « sysmaster-lab-… », résolu dans le registre configuré
--    (LAB_IMAGE_REGISTRY, LAB_IMAGE_TAG) : un lab ne peut pas lancer une image quelconque.
--  - labs.fault_scenarios porte les scripts de mise en panne, lancés dans la machine au démarrage ;
--    labs.validators les vérifications (script qui sort avec 0 quand l'objectif est atteint).
--  - L'ordre des scripts compte : colonne position.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

-- Les deux labs « conteneur » de démonstration (seed 001) visaient des images qui n'existent pas :
-- ils repassent en brouillon. Un lab sur machine réelle publié doit nommer une image de la plateforme.
UPDATE labs.lab_templates SET status = 'draft'
 WHERE runtime = 'container' AND status = 'published' AND (image_ref IS NULL OR image_ref !~ '^sysmaster-lab-[a-z0-9-]{1,40}$');

ALTER TABLE labs.lab_templates
  ADD CONSTRAINT lab_templates_container_chk
    CHECK (runtime <> 'container' OR status <> 'published' OR coalesce(image_ref, '') ~ '^sysmaster-lab-[a-z0-9-]{1,40}$');

ALTER TABLE labs.fault_scenarios ADD COLUMN position int NOT NULL DEFAULT 0;
ALTER TABLE labs.validators ADD COLUMN position int NOT NULL DEFAULT 0;
