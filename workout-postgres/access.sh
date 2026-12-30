#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
unset POSTGRES_PASSWORD WORKOUT_APP_PASSWORD WORKOUT_PG_PORT WORKOUT_WEB_PORT WORKOUT_ALLOWED_HOST
case "${1:-}" in
  initial|rotate) ;;
  *) echo "Usa sh access.sh rotate para invalidar el código del propietario y emitir otro." >&2; exit 1 ;;
esac
mkdir -p private
chmod 700 private
tmp=$(mktemp private/.code.XXXXXXXX)
trap 'rm -f "$tmp"' EXIT
docker compose exec -T api python server.py --postgres --owner-code "$1" > "$tmp"
if [ -s "$tmp" ]; then
  mv "$tmp" private/owner-code.txt
fi
if [ -s private/owner-code.txt ]; then
  echo "Código de acceso privado en workout-postgres/private/owner-code.txt"
else
  echo "Ya se emitió un código. Usa el anterior o consulta la recuperación en el README."
fi
