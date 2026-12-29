-- =============================================================================
-- Passeport public de compétences : une page qui réunit les certificats valides d'une personne.
-- Pourquoi :
--  - désactivé par défaut : pas de ligne, pas de page ; seule la personne l'active ;
--  - l'adresse est un jeton aléatoire (128 bits), jamais l'identifiant du compte : on ne parcourt pas
--    les passeports, et on n'en déduit rien ;
--  - désactiver supprime la ligne : l'ancien lien meurt, réactiver en crée un autre.
-- Rien n'est recopié ici : la page lit les certificats au moment de la visite (statut, signature).
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE assessment.skill_passports (
  user_id    uuid PRIMARY KEY REFERENCES iam.users(id) ON DELETE CASCADE,
  token      text NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
