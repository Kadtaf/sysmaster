-- =============================================================================
-- Organisations : domaines vérifiés et SSO (docs/08 « Licences d'organisation »).
-- Un gestionnaire déclare le domaine de messagerie de sa structure et prouve qu'il le contrôle par
-- un enregistrement DNS TXT. Une fois vérifié, les personnes dont l'adresse (vérifiée) est sur ce
-- domaine peuvent rejoindre l'organisation sans invitation, si le gestionnaire l'a permis ou si
-- elles se connectent par le fournisseur d'identité (SSO) de l'organisation.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE iam.organization_domains (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    uuid NOT NULL REFERENCES iam.organizations(id) ON DELETE CASCADE,
  domain             citext NOT NULL CHECK (domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'),
  -- Valeur publiée dans le DNS : rien de secret, elle ne prouve que le contrôle du domaine.
  verification_token text NOT NULL,
  verified_at        timestamptz,
  last_checked_at    timestamptz,
  -- Rejoindre sans invitation avec une adresse vérifiée du domaine (sinon : par le SSO seulement).
  auto_join          boolean NOT NULL DEFAULT false,
  created_by         uuid REFERENCES iam.users(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, domain)
);
-- Un domaine vérifié n'appartient qu'à une organisation.
CREATE UNIQUE INDEX organization_domains_verified_uq ON iam.organization_domains (domain) WHERE verified_at IS NOT NULL;

-- Fournisseur d'identité de l'organisation, déclaré dans Keycloak (alias de l'« Identity provider »).
-- sso_enforced : une adresse d'un domaine vérifié de l'organisation ne peut se connecter que par lui.
ALTER TABLE iam.organizations ADD COLUMN sso_idp_alias text UNIQUE CHECK (sso_idp_alias ~ '^[a-z0-9][a-z0-9_-]{1,62}$');
ALTER TABLE iam.organizations ADD COLUMN sso_enforced boolean NOT NULL DEFAULT false;
ALTER TABLE iam.organizations ADD CONSTRAINT organizations_sso_enforced_needs_alias CHECK (NOT sso_enforced OR sso_idp_alias IS NOT NULL);
COMMENT ON COLUMN iam.organizations.sso_config IS 'Inutilisée : remplacée par sso_idp_alias et sso_enforced (migration 037).';
