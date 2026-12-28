#!/usr/bin/env bash
# Checks the access rules against a throwaway Postgres. Usage: supabase/tests/run.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bin=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}
work=$(mktemp -d); as=""
if [ "$(id -u)" = 0 ]; then chown postgres "$work"; as="runuser -u postgres --"; fi
trap '$as "$bin/pg_ctl" -D "$work/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
$as "$bin/initdb" -D "$work/db" -U postgres -A trust >/dev/null
$as "$bin/pg_ctl" -D "$work/db" -o "-k $work -c listen_addresses='' -c fsync=off" -w -l "$work/log" start >/dev/null
sql() { $as "$bin/psql" -h "$work" -U postgres -v ON_ERROR_STOP=1 -q -X "$@"; }
cat "$here/stub_supabase.sql" "$here/live_tables.sql" "$here/seed.sql" | sql
cat "$here"/../migrations/*_device_sessions.sql | sql
cat "$here"/../migrations/*_employee_active.sql | sql
cat "$here"/../migrations/*_employee_sort_order.sql | sql
cat "$here"/../migrations/*_t_mix_plans.sql | sql
cat "$here/sales_plans.sql" | sql
cat "$here/access_before.sql" | sql
cat "$here/../rollout/lock_down_access.sql" | sql
cat "$here/access_after.sql" | sql
echo "Access rules: all checks passed"
