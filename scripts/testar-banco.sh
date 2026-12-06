#!/usr/bin/env bash
# Sobe um Postgres descartável, aplica as migrações e roda os testes do banco.
# Precisa do PostgreSQL 15+ instalado (initdb, pg_ctl, psql no PATH ou em /usr/lib/postgresql/*/bin).
set -euo pipefail
cd "$(dirname "$0")/.."

PGBIN="$(dirname "$(command -v initdb 2>/dev/null || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")"
DIR="$(mktemp -d)"
PORTA=54329
trap '"$PGBIN/pg_ctl" -D "$DIR" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT

"$PGBIN/initdb" -D "$DIR" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DIR" -o "-p $PORTA -k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
export PGHOST="$DIR" PGPORT="$PORTA" PGUSER=postgres PGDATABASE=postgres

psql -q -v ON_ERROR_STOP=1 -f supabase/testes/simular_supabase.sql
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -f supabase/seed.sql
psql -v ON_ERROR_STOP=1 -f supabase/testes/testes.sql 2>&1 | sed -n 's/.*NOTICE:  //p; /TESTES/p; /ERROR/p'
