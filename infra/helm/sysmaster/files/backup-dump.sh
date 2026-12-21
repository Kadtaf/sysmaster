#!/bin/sh
# Sauvegarde logique des bases (docs/09 §3). Une ligne « nom=variable » par base dans BACKUP_DATABASES ;
# la variable contient l'URL de connexion (lue dans le secret, jamais écrite dans les journaux).
# Chaque archive est relue par pg_restore --list : une archive tronquée fait échouer le job.
# Usage local : BACKUP_DATABASES="sysmaster=DATABASE_URL" OUT=/tmp/sauvegarde sh backup-dump.sh
set -eu
out="${OUT:-/backup}"
stamp="$(date -u +%Y-%m-%dT%H%MZ)"
dir="$out/$stamp"
mkdir -p "$dir"
echo "$BACKUP_DATABASES" | tr ' ' '\n' | while IFS='=' read -r name var; do
  [ -n "$name" ] || continue
  url="$(printenv "$var" || true)"
  if [ -z "$url" ]; then
    echo "ERREUR : $var est vide, la base « $name » n'est pas sauvegardée." >&2
    exit 1
  fi
  file="$dir/$name.dump"
  echo "Sauvegarde de « $name »…"
  pg_dump --format=custom --compress=6 --no-owner --file="$file" "$url"
  pg_restore --list "$file" > /dev/null
  tables="$(pg_restore --list "$file" | grep -c ' TABLE DATA ' || true)"
  size="$(wc -c < "$file")"
  echo "  ${size} octets, ${tables} tables."
  if [ "$tables" -eq 0 ]; then
    echo "ERREUR : l'archive de « $name » ne contient aucune table." >&2
    exit 1
  fi
done
(cd "$dir" && sha256sum ./*.dump > SHA256SUMS)
echo "$stamp" > "$out/DERNIERE"
echo "Archives prêtes dans $dir."
