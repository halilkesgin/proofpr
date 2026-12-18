#!/usr/bin/env bash
# Local Postgres for developing PRWitness and running the examples.
# Data lives in .dev/postgres (git-ignored), port 54329, with pg_stat_statements loaded.
# It never touches any other Postgres on the machine.
#
#   scripts/dev-postgres.sh start | stop | status
#
# Needs PostgreSQL 14+ binaries on PATH (initdb, pg_ctl). macOS: brew install postgresql@17
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/.dev/postgres"
PORT="${PRWITNESS_DEV_PG_PORT:-54329}"

case "${1:-}" in
  start)
    if [ ! -f "$DIR/PG_VERSION" ]; then
      mkdir -p "$DIR"
      initdb -D "$DIR" -U postgres --auth=trust >/dev/null
      cat >> "$DIR/postgresql.conf" <<CONF
listen_addresses = 'localhost'
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.track = all
CONF
    fi
    # The socket directory is passed at start (not stored in postgresql.conf) so the repo folder can be moved.
    pg_ctl -D "$DIR" -l "$DIR/server.log" -w status >/dev/null 2>&1 ||
      pg_ctl -D "$DIR" -l "$DIR/server.log" -o "-c unix_socket_directories='$DIR' -c port=$PORT" -w start >/dev/null
    echo "postgres://postgres@localhost:$PORT/postgres"
    ;;
  stop) pg_ctl -D "$DIR" -w stop >/dev/null && echo "stopped" ;;
  status) pg_ctl -D "$DIR" status ;;
  *) echo "usage: $0 start|stop|status" >&2; exit 1 ;;
esac
