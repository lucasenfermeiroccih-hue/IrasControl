#!/usr/bin/env bash
# Sobe um PostgreSQL local descartável, aplica stubs + migrações do Diagnóstico
# Situacional e roda os testes SQL. Uso: supabase/tests/diagnostico/rodar.sh
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../../.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/pgdiag.XXXXXX)"
chmod 777 "$DIR"
COPIA="$DIR/sql"; mkdir -p "$COPIA"
cp "$RAIZ"/supabase/tests/diagnostico/*.sql "$RAIZ"/supabase/migrations/202612031[34]*_diagnostico_*.sql "$RAIZ"/supabase/migrations/2026120[4-9]*_diagnostico_*.sql "$COPIA"/
cp "$RAIZ"/src/modules/situational-diagnosis/data/modelo-hgni.json "$COPIA"/
[ -f "$RAIZ/supabase/rollback/diagnostico_situacional_rollback.sql" ] && cp "$RAIZ/supabase/rollback/diagnostico_situacional_rollback.sql" "$COPIA"/
chmod -R a+rwX "$DIR"
COMO=""; [ "$(id -u)" = "0" ] && COMO="runuser -u postgres --"
$COMO "$PGBIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
$COMO "$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
trap '$COMO "$PGBIN/pg_ctl" -D "$DIR/data" stop -m fast >/dev/null; rm -rf "$DIR"' EXIT
P="$PGBIN/psql -h $DIR -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X"
$COMO $P -f "$COPIA/00_stubs_supabase.sql"
for m in "$COPIA"/202612031[34]*.sql "$COPIA"/2026120[4-9]*.sql; do echo "== migração $(basename "$m")"; $COMO $P -f "$m"; done
for t in "$COPIA"/[1-9]*_teste_*.sql; do echo "== $(basename "$t")"; (cd "$COPIA" && $COMO $P -o /dev/null -f "$t" 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /"); done
echo "TODOS OS TESTES PASSARAM"
