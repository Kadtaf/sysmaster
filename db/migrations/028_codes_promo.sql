-- Codes promo propres à SysMaster (docs/03 §2.11) : remise en pourcentage sur l'abonnement
-- (remise Stripe sur N mois) et sur les examens (en plus de la remise de l'offre).
-- Un code ne se modifie pas après création, sauf pour le désactiver ou changer sa fin et son plafond :
-- la remise Stripe correspondante, elle, ne peut plus changer.
-- La table prévue dès le schéma initial n'a jamais servi (aucun code ne la lit ni ne l'écrit) :
-- elle est remplacée par celle-ci, identifiée par un uuid pour les utilisations et les achats.
DROP TABLE billing.coupons;
CREATE TABLE billing.coupons (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text UNIQUE NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  percent_off         int NOT NULL CHECK (percent_off BETWEEN 1 AND 100),
  applies_to          text[] NOT NULL CHECK (cardinality(applies_to) > 0 AND applies_to <@ ARRAY['subscription','exam']),
  -- Abonnement : nombre de mois remisés (facture de chaque mois).
  subscription_months int NOT NULL DEFAULT 1 CHECK (subscription_months BETWEEN 1 AND 36),
  expires_at          timestamptz,
  max_redemptions     int CHECK (max_redemptions > 0),
  active              boolean NOT NULL DEFAULT true,
  stripe_coupon_id    text,
  created_by          uuid REFERENCES iam.users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- Une utilisation par compte et par code ; notée quand le paiement aboutit (ou à l'achat d'un examen offert).
CREATE TABLE billing.coupon_redemptions (
  coupon_id   uuid NOT NULL REFERENCES billing.coupons(id),
  user_id     uuid NOT NULL REFERENCES iam.users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('subscription','exam')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coupon_id, user_id)
);

ALTER TABLE billing.exam_purchases
  ADD COLUMN coupon_id  uuid REFERENCES billing.coupons(id),
  ADD COLUMN coupon_pct int NOT NULL DEFAULT 0 CHECK (coupon_pct BETWEEN 0 AND 100);
