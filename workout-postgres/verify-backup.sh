#!/bin/sh
# Restore one trusted archive in a new temporary database on this server.
set -eu
cd "$(dirname "$0")"
unset POSTGRES_PASSWORD WORKOUT_APP_PASSWORD WORKOUT_PG_PORT
if [ "$#" -ne 1 ] || [ ! -s "$1" ]; then
  echo "Uso desde workout-postgres: sh verify-backup.sh backups/archivo.dump" >&2
  exit 1
fi
db="workout_check_$(openssl rand -hex 10)"
docker compose exec -T postgres createdb -U workout_owner -T template0 "$db"
cleanup() {
  docker compose exec -T postgres dropdb -U workout_owner "$db"
}
trap cleanup EXIT
docker compose exec -T postgres pg_restore --exit-on-error -U workout_owner -d "$db" < "$1"
docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U workout_owner -d "$db" < sql/90-verify.sql
echo "Restauración de prueba correcta."
