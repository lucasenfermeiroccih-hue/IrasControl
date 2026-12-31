#!/usr/bin/env bash
# PostgreSQL local descartável: stubs + migração do NVH + testes. Uso: supabase/tests/nvh/rodar.sh
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../../.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/pgnvh.XXXXXX)"; mkdir "$DIR/sql"
cp "$RAIZ"/supabase/tests/diagnostico/00_stubs_supabase.sql "$RAIZ"/supabase/tests/nvh/*.sql "$RAIZ"/supabase/migrations/*_nvh_*.sql \
   "$RAIZ"/supabase/rollback/nvh_rollback.sql "$DIR/sql/"
chmod -R a+rwX "$DIR"
COMO=""; [ "$(id -u)" = "0" ] && COMO="runuser -u postgres --"
$COMO "$PGBIN/initdb" --locale=C.UTF-8 -E UTF8 -D "$DIR/data" -A trust -U postgres >/dev/null
$COMO "$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
trap '$COMO "$PGBIN/pg_ctl" -D "$DIR/data" stop -m fast >/dev/null; rm -rf "$DIR"' EXIT
cd "$DIR/sql"
for f in 00_stubs_supabase.sql 05_stubs_fora_do_nvh.sql 20*_nvh_*.sql 10_teste_nvh.sql 20_teste_livro.sql 30_teste_transito.sql 40_teste_paineis.sql 50_teste_paciente.sql 60_teste_direcao.sql 70_teste_perfis.sql 90_teste_rollback.sql; do
  echo "== $f"; $COMO "$PGBIN/psql" -h "$DIR" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -o /dev/null -f "$f" 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /"
done
echo "TODOS OS TESTES PASSARAM"
