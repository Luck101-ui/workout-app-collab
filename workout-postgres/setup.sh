#!/bin/sh
set -eu
cd "$(dirname "$0")"
command -v docker >/dev/null || { echo "Instala Docker con Compose primero." >&2; exit 1; }
docker compose version >/dev/null
docker info >/dev/null 2>&1 || { echo "Abre Docker Desktop y espera a que esté activo." >&2; exit 1; }
unset POSTGRES_PASSWORD WORKOUT_APP_PASSWORD WORKOUT_PG_PORT
if [ ! -f .env ]; then
  if docker volume inspect workout-postgres_workout_pg_data >/dev/null 2>&1; then
    echo "Ya existe un volumen. Recupera su .env original antes de continuar." >&2
    exit 1
  fi
  command -v openssl >/dev/null || { echo "Se requiere openssl." >&2; exit 1; }
  umask 077
  owner_password=$(openssl rand -hex 32)
  app_password=$(openssl rand -hex 32)
  (set -C; printf 'POSTGRES_PASSWORD=%s\nWORKOUT_APP_PASSWORD=%s\nWORKOUT_PG_PORT=5433\n' "$owner_password" "$app_password" > .env)
  echo "Credenciales generadas en .env (privado)."
fi
docker compose up -d --wait --wait-timeout 180
docker compose exec -T postgres sh -ec '
  export PGPASSWORD="$POSTGRES_PASSWORD"
  psql -X -h 127.0.0.1 -U workout_owner -d workout -c "SELECT 1" >/dev/null
  export PGPASSWORD="$WORKOUT_APP_PASSWORD"
  exec psql -X -h 127.0.0.1 -U workout_app -d workout -v ON_ERROR_STOP=1
' < sql/90-verify.sql
echo "PostgreSQL listo en $(docker compose port postgres 5432)."
