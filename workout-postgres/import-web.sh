#!/bin/sh
# One consistent web backup -> one new, inactive account. Never edit the source.
set -eu
if [ "$#" -ne 3 ]; then
  echo 'Uso: sh import-web.sh /ruta/copia.sqlite3 id-nuevo "Nombre"' >&2
  exit 1
fi
case "$1" in
  /*) source_file=$1 ;;
  *) source_file=$PWD/$1 ;;
esac
cd "$(dirname "$0")"
unset POSTGRES_PASSWORD WORKOUT_APP_PASSWORD WORKOUT_PG_PORT
umask 077
tmp=$(mktemp "${TMPDIR:-/tmp}/workout-import.XXXXXXXX")
trap 'rm -f "$tmp"' EXIT
python3 -B export_web_sqlite.py "$source_file" --account "$2" --name "$3" > "$tmp"
docker compose exec -T postgres psql -X -q -U workout_app -d workout -v ON_ERROR_STOP=1 < "$tmp"
echo "Importación terminada. En Alpha testers, emite un código y habilita el acceso de esta cuenta."
