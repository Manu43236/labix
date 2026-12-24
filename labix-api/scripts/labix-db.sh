#!/usr/bin/env bash
# Project-local MySQL for LABIX dev only. Separate datadir/port/socket — never
# touches the machine's other MySQL instances. Password lives in labix-api/.env.
#
#   ./scripts/labix-db.sh init    # one-time: create datadir + labix db/user, write .env
#   ./scripts/labix-db.sh start   # start the local instance
#   ./scripts/labix-db.sh stop    # stop it
#   ./scripts/labix-db.sh status  # ping
set -euo pipefail

BASE="/Users/manu/Documents/LABIX/.local-mysql"
DATADIR="$BASE/data"
SOCK="$BASE/mysql.sock"
PID="$BASE/mysqld.pid"
PORT=3307
ENV_FILE="/Users/manu/Documents/LABIX/labix-api/.env"

MYSQLD="/opt/homebrew/opt/mysql/bin/mysqld"
MYSQL="/opt/homebrew/opt/mysql/bin/mysql"
MYSQLADMIN="/opt/homebrew/opt/mysql/bin/mysqladmin"

start_server() {
  if [ -S "$SOCK" ]; then echo "already running"; return; fi
  "$MYSQLD" --datadir="$DATADIR" --socket="$SOCK" --port="$PORT" \
    --pid-file="$PID" --mysqlx=OFF --bind-address=127.0.0.1 --daemonize
  for i in $(seq 1 30); do [ -S "$SOCK" ] && break; sleep 0.5; done
  echo "started on 127.0.0.1:$PORT"
}

case "${1:-}" in
  init)
    mkdir -p "$DATADIR"
    if [ ! -d "$DATADIR/mysql" ]; then
      "$MYSQLD" --initialize-insecure --datadir="$DATADIR"
    fi
    start_server
    PASS="$(openssl rand -hex 16)"
    "$MYSQL" --socket="$SOCK" -u root <<SQL
CREATE DATABASE IF NOT EXISTS labix CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'labix'@'127.0.0.1' IDENTIFIED BY '${PASS}';
CREATE USER IF NOT EXISTS 'labix'@'localhost' IDENTIFIED BY '${PASS}';
GRANT ALL PRIVILEGES ON labix.* TO 'labix'@'127.0.0.1';
GRANT ALL PRIVILEGES ON labix.* TO 'labix'@'localhost';
ALTER USER 'root'@'localhost' IDENTIFIED BY '${PASS}';
FLUSH PRIVILEGES;
SQL
    # Point .env DATABASE_URL at the local instance (password stays in gitignored .env).
    URL="mysql://labix:${PASS}@127.0.0.1:${PORT}/labix"
    if grep -q '^DATABASE_URL=' "$ENV_FILE"; then
      /usr/bin/sed -i '' "s|^DATABASE_URL=.*|DATABASE_URL=\"${URL}\"|" "$ENV_FILE"
    else
      printf 'DATABASE_URL="%s"\n' "$URL" >> "$ENV_FILE"
    fi
    echo "init complete: db=labix user=labix host=127.0.0.1 port=${PORT}"
    ;;
  start) start_server ;;
  stop)
    [ -S "$SOCK" ] && "$MYSQLADMIN" --socket="$SOCK" -u root -p"$(sed -n 's#^DATABASE_URL="mysql://labix:\([^@]*\)@.*#\1#p' "$ENV_FILE")" shutdown 2>/dev/null || echo "not running"
    ;;
  status)
    "$MYSQLADMIN" --socket="$SOCK" -u root -p"$(sed -n 's#^DATABASE_URL="mysql://labix:\([^@]*\)@.*#\1#p' "$ENV_FILE")" ping 2>/dev/null || echo "down"
    ;;
  *) echo "usage: $0 {init|start|stop|status}"; exit 1 ;;
esac
