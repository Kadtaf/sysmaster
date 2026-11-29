-- Notifications push (docs/03 §2.9, application mobile). Un appareil = le jeton du service Expo qui
-- désigne l'application sur un téléphone. Un même téléphone passé à un autre compte change de
-- propriétaire (jeton unique). Une ligne channel = 'push' de notification.notifications est un envoi
-- à faire, comme pour l'e-mail : sent_at reste vide tant qu'il n'est pas parti.
CREATE TABLE IF NOT EXISTS notification.push_devices (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES iam.users(id) ON DELETE CASCADE,
  token        text NOT NULL UNIQUE CHECK (length(token) <= 200),
  platform     text NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_devices_user_idx ON notification.push_devices (user_id);

CREATE INDEX IF NOT EXISTS notifications_push_pending_idx ON notification.notifications (next_attempt_at NULLS FIRST, created_at)
  WHERE channel = 'push' AND sent_at IS NULL;
