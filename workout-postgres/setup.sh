#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
if [ ! -f ../backend/postgres.py ] || [ ! -f ../frontend/static/index.html ]; then
  echo "Descarga y descomprime el proyecto completo. Mantén workout-postgres dentro de él." >&2
  exit 1
fi
command -v docker >/dev/null || { echo "Instala Docker Desktop con Compose primero." >&2; exit 1; }
docker compose version >/dev/null
docker info >/dev/null 2>&1 || { echo "Abre Docker Desktop y espera a que esté activo." >&2; exit 1; }
unset POSTGRES_PASSWORD WORKOUT_APP_PASSWORD WORKOUT_PG_PORT WORKOUT_WEB_PORT WORKOUT_ALLOWED_HOST WORKOUT_FILES_USER
if [ ! -f .env ]; then
  if docker volume inspect workout-postgres_workout_pg_data >/dev/null 2>&1; then
    echo "Ya existe un volumen. Recupera su .env original antes de continuar." >&2
    exit 1
  fi
  owner_password=$(openssl rand -hex 32)
  app_password=$(openssl rand -hex 32)
  (set -C; printf 'POSTGRES_PASSWORD=%s\nWORKOUT_APP_PASSWORD=%s\nWORKOUT_PG_PORT=5433\nWORKOUT_WEB_PORT=8517\nWORKOUT_ALLOWED_HOST=\n' "$owner_password" "$app_password" > .env)
  echo "Credenciales generadas en .env (privado)."
fi
chmod 600 .env
if ! grep -q '^WORKOUT_FILES_USER=' .env; then
  printf '\nWORKOUT_FILES_USER=%s:%s\n' "$(id -u)" "$(id -g)" >> .env
fi
mkdir -p private backups/automatic backups/status
chmod 755 backups/status
chmod 700 private backups backups/automatic
if [ ! -e private/backup-password ]; then
  (set -C; openssl rand -hex 32 > private/backup-password)
fi
chmod 600 private/backup-password
password=$(cat private/backup-password)
case "$password" in
  *[!0-9a-f]*) echo "Revisa private/backup-password." >&2; exit 1 ;;
esac
[ "${#password}" -eq 64 ] || { echo "Revisa private/backup-password." >&2; exit 1; }
docker compose config --quiet
docker compose build api backups
docker compose up -d --wait --wait-timeout 180 postgres
# Empty volumes migrate at init. Back up older volumes before upgrading in place.
version=$(docker compose exec -T postgres psql -XAt -v ON_ERROR_STOP=1 -U workout_owner -d workout -c 'SELECT max(version) FROM workout.schema_migrations')
case "$version" in
  1) sh backup.sh
     docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U workout_owner -d workout < sql/04-backend.sql ;;
  2|3) sh backup.sh ;;
  4) ;;
  *) echo "Versión de PostgreSQL de Workout inesperada. Revisa el volumen antes de continuar." >&2; exit 1 ;;
esac
if [ "$version" -lt 3 ]; then
  docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U workout_owner -d workout < sql/05-sync-social.sql
fi
docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U workout_owner -d workout < sql/06-social-bridge.sql
if [ "$version" -lt 4 ]; then
  docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U workout_owner -d workout < sql/07-device-sessions.sql
fi
docker compose exec -T postgres sh -ec '
  export PGPASSWORD="$POSTGRES_PASSWORD"
  psql -X -h 127.0.0.1 -U workout_owner -d workout -c "SELECT 1" >/dev/null
  export PGPASSWORD="$WORKOUT_APP_PASSWORD"
  exec psql -X -h 127.0.0.1 -U workout_app -d workout -v ON_ERROR_STOP=1
' < sql/90-verify.sql
docker compose up -d --wait --wait-timeout 180 api
sh access.sh initial
# Feed the private password through stdin, never command arguments or logs.
{ printf '%s\n' "$password"; cat backup-role.sql; } | docker compose exec -T postgres sh -ec '
  IFS= read -r WORKOUT_BACKUP_PASSWORD
  export WORKOUT_BACKUP_PASSWORD
  exec psql -Xq -v ON_ERROR_STOP=1 -U workout_owner -d workout
'
docker compose up -d --no-deps --wait --wait-timeout 600 backups
echo "Último respaldo automático en backups/automatic/"
docker compose exec -T backups python3 -B /opt/automatic_backup.py status
port=$(docker compose port api "$(docker compose exec -T api printenv WORKOUT_WEB_PORT)")
echo "Workout listo. Abre http://$port en el Mac mini."
