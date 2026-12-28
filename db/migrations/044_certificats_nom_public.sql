-- =============================================================================
-- Certificats : le titulaire choisit si son nom s'affiche sur la page publique de vérification.
-- Pourquoi :
--  - la page /verify/<numéro> est publique : le nom complet y est affiché par défaut (c'est ce que
--    vérifie un recruteur), mais le titulaire peut le masquer, certificat par certificat ;
--  - ce choix d'affichage ne fait pas partie du contenu signé : le masquer ne change ni la
--    signature ni sa vérification, faite côté serveur sur le nom enregistré ;
--  - nom masqué : le PDF (qui porte le nom) n'est délivré qu'au titulaire connecté, et un tiers
--    peut seulement confirmer un nom qu'il connaît déjà (oui / non), sans que le nom soit publié.
-- Compatibilité : rien n'est réécrit ; les certificats existants gardent leur nom affiché.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

ALTER TABLE assessment.certificates
  ADD COLUMN holder_name_public boolean NOT NULL DEFAULT true;
