#!/bin/sh
# Test de restauration (docs/09 §4) : une sauvegarde n'a de valeur que si elle se restaure.
# Restaure l'archive de l'application dans une base de test VIDE et JETABLE, puis vérifie que les
# données essentielles sont là. Ne visez jamais la base de production : le script la viderait.
# Usage : RESTORE_TEST_DATABASE_URL=postgres://…/sysmaster_restore sh backup-verify.sh <dossier d'archives>
set -eu
dir="${1:?dossier contenant sysmaster.dump et SHA256SUMS}"
url="${RESTORE_TEST_DATABASE_URL:?RESTORE_TEST_DATABASE_URL manquante}"
if [ -n "${DATABASE_URL:-}" ] && [ "$url" = "$DATABASE_URL" ]; then
  echo "ERREUR : la base de test est la base de l'application. Arrêt." >&2
  exit 1
fi
(cd "$dir" && sha256sum -c SHA256SUMS)
start="$(date +%s)"
# Base de test remise à zéro : on supprime les schémas applicatifs qu'une vérification précédente a laissés.
psql -v ON_ERROR_STOP=1 -q "$url" <<'SQL'
DO $$
DECLARE s text;
BEGIN
  FOR s IN SELECT nspname FROM pg_namespace
            WHERE nspname NOT IN ('public', 'information_schema') AND nspname NOT LIKE 'pg\_%'
  LOOP
    EXECUTE format('DROP SCHEMA %I CASCADE', s);
  END LOOP;
END $$;
SQL
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$url" "$dir/sysmaster.dump"
duration=$(( $(date +%s) - start ))

q() { psql -tAq -v ON_ERROR_STOP=1 "$url" -c "$1"; }
migrations="$(q 'SELECT count(*) FROM platform.schema_migrations')"
users="$(q 'SELECT count(*) FROM iam.users')"
courses="$(q "SELECT count(*) FROM learning.courses WHERE status = 'published'")"
commands="$(q "SELECT count(*) FROM kb.commands WHERE status = 'published'")"
last="$(q 'SELECT coalesce(max(occurred_at)::text, $$aucune$$) FROM platform.outbox_events')"
echo "Restauration en ${duration} s : ${migrations} migrations, ${users} comptes, ${courses} cours, ${commands} fiches ; dernière activité : ${last}."
fail=0
[ "$migrations" -gt 0 ] || { echo "ERREUR : aucune migration dans la sauvegarde." >&2; fail=1; }
[ "$courses" -gt 0 ] || { echo "ERREUR : aucun cours publié dans la sauvegarde." >&2; fail=1; }
[ "$commands" -gt 0 ] || { echo "ERREUR : aucune fiche publiée dans la sauvegarde." >&2; fail=1; }
if [ -n "${MIN_USERS:-}" ] && [ "$users" -lt "$MIN_USERS" ]; then
  echo "ERREUR : ${users} comptes, moins que le minimum attendu (${MIN_USERS})." >&2
  fail=1
fi
[ "$fail" -eq 0 ] && echo "Test de restauration réussi."
exit "$fail"
