#!/bin/sh
# One compressed dump per day into ./backups, kept KEEP_DAYS days (default 400, more than one year).
set -eu
while true; do
  f="/backups/savta-$(date -u +%Y%m%d-%H%M).dump"
  if pg_dump -Fc -f "$f.tmp"; then mv "$f.tmp" "$f"; echo "backup ok $f"; else rm -f "$f.tmp"; echo "backup FAILED" >&2; fi
  find /backups -name 'savta-*.dump' -mtime +"${KEEP_DAYS:-400}" -delete
  sleep 86400
done
