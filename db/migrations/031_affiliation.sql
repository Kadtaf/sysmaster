-- =============================================================================
-- Affiliation (docs/03 §2.11) : un apprenant partage son lien d'invitation ; quand une personne
-- invitée s'abonne, il touche une part de ses paiements d'abonnement pendant une durée limitée.
-- Les tables billing.affiliates et billing.referrals existaient depuis le schéma initial, vides.
--  - Une commission naît d'une facture d'abonnement payée (webhook Stripe), une seule par facture.
--  - Elle reste en attente pendant le délai de rétractation et de remboursement, puis devient
--    versable ; un administrateur peut l'annuler (remboursement, fraude).
--  - Les versements passent par Stripe Connect (compte Express de la personne), fermés sans clé.
--    Ce compte est commun à l'affiliation et à la vente sur la marketplace : billing.payout_accounts.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

-- Compte de versement Stripe Connect d'une personne (affiliation, ventes) : un seul par compte SysMaster.
CREATE TABLE billing.payout_accounts (
  user_id           uuid PRIMARY KEY REFERENCES iam.users(id),
  stripe_account_id text UNIQUE NOT NULL,
  -- Relu chez Stripe (prêt à recevoir des virements) à chaque consultation.
  payouts_enabled   boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE billing.affiliates
  DROP COLUMN stripe_connect_account_id,
  ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  ADD COLUMN terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT affiliates_commission_pct_chk CHECK (commission_pct >= 0 AND commission_pct <= 50),
  ADD CONSTRAINT affiliates_code_chk CHECK (referral_code ~ '^[A-Z0-9]{6,16}$');

-- La commission se calcule facture par facture (billing.affiliate_commissions), plus sur la ligne.
ALTER TABLE billing.referrals
  DROP COLUMN commission_cents,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX referrals_affiliate_idx ON billing.referrals (affiliate_id);

CREATE TABLE billing.affiliate_payouts (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id       uuid NOT NULL REFERENCES billing.affiliates(id),
  amount_cents       int NOT NULL CHECK (amount_cents > 0),
  currency           char(3) NOT NULL DEFAULT 'EUR',
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  stripe_transfer_id text UNIQUE,
  failure            text,
  created_by         uuid REFERENCES iam.users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  paid_at            timestamptz
);

CREATE TABLE billing.affiliate_commissions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id      uuid NOT NULL REFERENCES billing.affiliates(id),
  referral_id       uuid NOT NULL REFERENCES billing.referrals(id),
  stripe_invoice_id text UNIQUE NOT NULL,
  base_cents        int NOT NULL CHECK (base_cents > 0),
  commission_pct    numeric(5,2) NOT NULL,
  amount_cents      int NOT NULL CHECK (amount_cents >= 0),
  currency          char(3) NOT NULL DEFAULT 'EUR',
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'void')),
  -- Versable à partir de cette date (fin du délai de remboursement).
  available_at      timestamptz NOT NULL,
  -- Versement qui la règle : posé dès que le versement est réservé, retiré s'il échoue.
  payout_id         uuid REFERENCES billing.affiliate_payouts(id),
  void_reason       text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'paid' OR payout_id IS NOT NULL),
  CHECK (status <> 'void' OR payout_id IS NULL)
);
CREATE INDEX affiliate_commissions_affiliate_idx ON billing.affiliate_commissions (affiliate_id, status);
