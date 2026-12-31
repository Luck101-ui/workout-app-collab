#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
unset POSTGRES_PASSWORD WORKOUT_APP_PASSWORD WORKOUT_PG_PORT
mkdir -p backups
file="backups/workout-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
tmp="$file.partial"
trap 'rm -f "$tmp"' EXIT HUP INT TERM
docker compose exec -T postgres pg_dump -U workout_owner -d workout -Fc \
  --exclude-table-data=workout.device_sessions --exclude-table-data=workout.device_links > "$tmp"
docker compose exec -T postgres pg_restore --list < "$tmp" >/dev/null
mv "$tmp" "$file"
trap - EXIT HUP INT TERM
echo "Respaldo creado y listado correctamente en $file"
