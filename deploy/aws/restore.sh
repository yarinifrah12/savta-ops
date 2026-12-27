#!/bin/sh
# Restore one daily backup into the server's database (replaces current data). Usage: sh restore.sh backups/savta-YYYYMMDD-HHMM.dump
set -eu
f="${1:?give a backup file}"
docker compose stop app
docker compose exec -T db sh -c 'dropdb -U savta --if-exists savta && createdb -U savta savta'
docker compose exec -T db pg_restore -U savta -d savta --no-owner --no-privileges < "$f"
docker compose start app
