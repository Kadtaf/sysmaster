-- =============================================================================
-- Marketplace (docs/03 §2.11) : un auteur vend un cours qu'il a écrit et fait relire.
--  - Le vendeur accepte les conditions de vente ; il est payé par Stripe Connect (billing.payout_accounts).
--  - Une mise en vente (prix) est validée par un administrateur avant d'être visible.
--  - Un cours en vente reste lisible en aperçu (première leçon) ; le reste est réservé aux personnes
--    qui y ont accès : achat, apprenants qui l'avaient déjà commencé, accès offert par un administrateur.
--  - Chaque vente payée rapporte au vendeur sa part du montant hors taxes (70 % par défaut),
--    versable après le délai de remboursement ; un remboursement retire l'accès et la part non versée.
-- Les tables billing.marketplace_products et billing.marketplace_orders existaient depuis le schéma
-- initial, vides : elles sont redéfinies ici. (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE billing.sellers (
  user_id           uuid PRIMARY KEY REFERENCES iam.users(id),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  -- Part du vendeur sur le montant hors taxes de chaque vente.
  revenue_share_pct numeric(5,2) NOT NULL CHECK (revenue_share_pct >= 0 AND revenue_share_pct <= 100),
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now()
);

DROP TABLE billing.marketplace_orders;
DROP TABLE billing.marketplace_products;
ALTER TABLE labs.lab_templates DROP COLUMN marketplace_product_id;

CREATE TABLE billing.marketplace_products (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id    uuid NOT NULL REFERENCES billing.sellers(user_id),
  -- Une seule mise en vente par cours ; d'autres types de contenu viendront (labs).
  course_id    uuid UNIQUE NOT NULL REFERENCES learning.courses(id),
  price_cents  int NOT NULL CHECK (price_cents BETWEEN 100 AND 50000),
  currency     char(3) NOT NULL DEFAULT 'EUR',
  -- pending : à valider ; published : en vente ; rejected : refusée (motif) ; retired : retirée de la vente.
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected', 'retired')),
  review_note  text,
  reviewed_by  uuid REFERENCES iam.users(id),
  reviewed_at  timestamptz,
  published_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketplace_products_seller_idx ON billing.marketplace_products (seller_id);

CREATE TABLE billing.seller_payouts (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id          uuid NOT NULL REFERENCES billing.sellers(user_id),
  amount_cents       int NOT NULL CHECK (amount_cents > 0),
  currency           char(3) NOT NULL DEFAULT 'EUR',
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  stripe_transfer_id text UNIQUE,
  failure            text,
  created_by         uuid REFERENCES iam.users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  paid_at            timestamptz
);

CREATE TABLE billing.marketplace_orders (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id                 uuid NOT NULL REFERENCES billing.marketplace_products(id),
  buyer_id                   uuid NOT NULL REFERENCES iam.users(id),
  seller_id                  uuid NOT NULL REFERENCES billing.sellers(user_id),
  -- Prix TTC affiché au moment de la commande.
  amount_cents               int NOT NULL CHECK (amount_cents > 0),
  currency                   char(3) NOT NULL DEFAULT 'EUR',
  status                     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'refunded')),
  -- Demande d'accès immédiat et renoncement au droit de rétractation (contenu numérique, art. L221-28 13° du Code de la consommation).
  withdrawal_waiver_at       timestamptz NOT NULL,
  stripe_checkout_session_id text UNIQUE,
  stripe_payment_intent_id   text UNIQUE,
  -- Connus au paiement : taxes collectées, montant hors taxes, part et gain du vendeur.
  tax_cents                  int,
  net_cents                  int,
  share_pct                  numeric(5,2),
  seller_cents               int,
  -- Gain du vendeur : none (pas encore payé), pending (en attente ou versable), paid (versé), void (remboursé, annulé).
  earning_status             text NOT NULL DEFAULT 'none' CHECK (earning_status IN ('none', 'pending', 'paid', 'void')),
  available_at               timestamptz,
  payout_id                  uuid REFERENCES billing.seller_payouts(id),
  void_reason                text,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  paid_at                    timestamptz,
  refunded_at                timestamptz,
  CHECK (earning_status <> 'paid' OR payout_id IS NOT NULL),
  CHECK (earning_status <> 'void' OR payout_id IS NULL)
);
-- Plusieurs commandes en attente sont possibles (paiement abandonné puis repris) ; l'accès, lui, est unique.
CREATE INDEX marketplace_orders_seller_idx ON billing.marketplace_orders (seller_id, earning_status);
CREATE INDEX marketplace_orders_buyer_idx ON billing.marketplace_orders (buyer_id);

-- Qui peut lire un cours vendu au-delà de l'aperçu.
CREATE TABLE billing.marketplace_access (
  product_id uuid NOT NULL REFERENCES billing.marketplace_products(id),
  user_id    uuid NOT NULL REFERENCES iam.users(id),
  -- purchase : achat ; early : avait commencé le cours avant sa mise en vente ; gift : offert par un administrateur.
  source     text NOT NULL CHECK (source IN ('purchase', 'early', 'gift')),
  order_id   uuid REFERENCES billing.marketplace_orders(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, user_id),
  CHECK ((source = 'purchase') = (order_id IS NOT NULL))
);
CREATE INDEX marketplace_access_user_idx ON billing.marketplace_access (user_id);
