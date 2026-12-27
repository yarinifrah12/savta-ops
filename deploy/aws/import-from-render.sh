#!/bin/sh
# Copy all data from the Render database into the server's database. Run ONCE, from deploy/aws, before go-live.
# Usage: RENDER_DB_URL='<External Database URL from Render>' sh import-from-render.sh
# The URL is passed only through the environment, never stored in a file.
set -eu
: "${RENDER_DB_URL:?set RENDER_DB_URL}"
mkdir -p backups
f="backups/render-export-$(date -u +%Y%m%d-%H%M).dump"
docker compose run --rm --no-deps -e RENDER_DB_URL backup sh -c 'pg_dump -Fc --no-owner --no-privileges -d "$RENDER_DB_URL" -f /'"$f"
echo "exported to $f"
docker compose stop app
docker compose exec -T db sh -c 'dropdb -U savta --if-exists savta && createdb -U savta savta'
docker compose exec -T db pg_restore -U savta -d savta --no-owner --no-privileges < "$f"
docker compose start app
echo "import done; check the site, then the Render database can be left to expire"
