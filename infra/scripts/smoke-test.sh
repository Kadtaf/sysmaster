#!/usr/bin/env bash
# Test de fumée d'un déploiement (CD de test et mise en production).
# Usage : infra/scripts/smoke-test.sh <hôte> <étiquette attendue, ex. sha-0123456789ab>
# Échoue si l'API n'annonce pas cette version, ou si le site, l'API ou les fiches ne répondent pas.
set -euo pipefail
host="$1"
tag="$2"
body=""
for _ in $(seq 1 30); do
  if body=$(curl -sf --max-time 10 "https://${host}/api/v1/health"); then
    grep -q "\"version\":\"${tag}\"" <<<"$body" && break
  fi
  sleep 5
done
echo "API : ${body:-pas de réponse}"
grep -q "\"version\":\"${tag}\"" <<<"$body" || { echo "::error::L'API n'annonce pas la version ${tag}."; exit 1; }
curl -sf --max-time 10 "https://${host}/healthz" >/dev/null || { echo "::error::Le site (/healthz) ne répond pas."; exit 1; }
curl -sf --max-time 10 "https://${host}/api/v1/kb/commands" >/dev/null || { echo "::error::La lecture des fiches (/api/v1/kb/commands) échoue."; exit 1; }
curl -sf --max-time 10 -o /dev/null "https://${host}/" || { echo "::error::La page d'accueil ne répond pas."; exit 1; }
echo "Test de fumée réussi pour ${tag} sur ${host}."
