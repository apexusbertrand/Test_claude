#!/usr/bin/env bash
# Teste la migration et les règles d'accès sur un PostgreSQL jetable.
# Ne touche à aucune base existante. Prérequis : PostgreSQL 15 ou plus.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -n "$bin" ] || bin="$(dirname "$(command -v initdb)")"
work="$(mktemp -d)"

# PostgreSQL refuse de tourner en root : on passe alors par l'utilisateur postgres.
as() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
if [ "$(id -u)" = 0 ]; then chown postgres "$work"; fi

cleanup() { as "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

as "$bin/initdb" -D "$work/data" -U postgres -A trust --locale=C.UTF-8 >/dev/null
as "$bin/pg_ctl" -D "$work/data" -w -l "$work/log" \
  -o "-c listen_addresses='' -c unix_socket_directories='$work' -c fsync=off" start >/dev/null

run() { PGOPTIONS='-c client_min_messages=notice' "$bin/psql" -h "$work" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -t "$@"; }

run -f "$here/00_supabase_stub.sql"
for migration in "$here"/../migrations/*.sql; do run -f "$migration"; done
run -f "$here/10_regles.sql" -f "$here/20_messagerie.sql" 2>&1 | grep -E 'NOTICE|ERROR|ECHEC|CONTEXT' | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR): +//' | tee "$work/out"
status="${PIPESTATUS[0]}"

echo "$(grep -c '^ok ' "$work/out" || true) vérifications réussies"
exit "$status"
