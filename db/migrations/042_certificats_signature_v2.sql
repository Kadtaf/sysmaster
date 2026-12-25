-- =============================================================================
-- Certificats : rotation des clés de signature et contenu signé v2.
-- Pourquoi :
--  - jusqu'ici, une seule clé vérifiait tout : changer CERT_SIGNING_KEY rendait invérifiables les
--    certificats déjà émis. Chaque clé publique utilisée est désormais conservée (signing_keys),
--    et chaque nouveau certificat garde l'identifiant de la clé qui l'a signé (key_id) ;
--  - la clé de développement (dérivée d'une phrase écrite dans le dépôt) est marquée is_dev :
--    en production, une signature faite avec elle n'est jamais reconnue valide ;
--  - le contenu signé v2 couvre aussi l'identifiant du certificat et du titulaire, la session
--    d'examen, le score, le seuil de réussite, les labs validés et la version du référentiel.
-- Compatibilité : rien n'est supprimé ni réécrit. Les certificats existants gardent leur format
-- SM-CERT-v1 et key_id NULL ; ils restent vérifiables avec les clés connues.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

CREATE TABLE assessment.signing_keys (
  key_id         text PRIMARY KEY,               -- ed25519:<16 premiers hex du SHA-256 de la clé publique SPKI>
  algorithm      text NOT NULL DEFAULT 'ed25519' CHECK (algorithm = 'ed25519'),
  public_key_pem text NOT NULL,
  is_dev         boolean NOT NULL DEFAULT false,
  first_seen_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE assessment.certificates
  ADD COLUMN signature_format  text NOT NULL DEFAULT 'SM-CERT-v1' CHECK (signature_format IN ('SM-CERT-v1', 'SM-CERT-v2')),
  ADD COLUMN key_id            text REFERENCES assessment.signing_keys(key_id),
  ADD COLUMN pass_score        int,
  ADD COLUMN validated_labs    text[],
  ADD COLUMN framework_version text;

-- Un certificat v2 désigne toujours sa clé et ses résultats signés.
ALTER TABLE assessment.certificates ADD CONSTRAINT certificates_v2_complete CHECK (
  signature_format = 'SM-CERT-v1'
  OR (key_id IS NOT NULL AND exam_session_id IS NOT NULL AND score IS NOT NULL AND pass_score IS NOT NULL AND validated_labs IS NOT NULL)
);

-- Une session d'examen ne délivre qu'un certificat (double remise, double clic, course).
CREATE UNIQUE INDEX certificates_one_per_session_idx ON assessment.certificates (exam_session_id) WHERE exam_session_id IS NOT NULL;
