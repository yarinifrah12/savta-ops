#!/bin/sh
# Copies the recent daily dumps to a separate S3 bucket, so the data survives even if this server is lost.
# Run from host cron (see docs/deploy-aws.md). The server role may only PUT into the bucket (no list/delete);
# the bucket deletes objects after 400 days. Bucket name comes from OFFSITE_BUCKET in .env.
set -eu
cd "$(dirname "$0")"
B=$(grep -E '^OFFSITE_BUCKET=' .env | cut -d= -f2-)
[ -n "$B" ] || { echo "OFFSITE_BUCKET not set" >&2; exit 1; }
find backups -name 'savta-*.dump' -mtime -2 | while read -r f; do
  aws s3 cp --only-show-errors --region il-central-1 "$f" "s3://$B/$(basename "$f")"
  echo "offsite ok $f"
done
