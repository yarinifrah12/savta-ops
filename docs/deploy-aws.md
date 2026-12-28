# Deploy on our own server (AWS)

Everything runs on one Linux server with Docker: Postgres, the app, Caddy (automatic HTTPS) and a daily backup.
Files: `Dockerfile`, `deploy/aws/`.

## 1. Server
- Ubuntu 22.04/24.04, at least 1 GB RAM (2 GB recommended for the build), 20 GB disk.
- Security group / firewall: open 22 (SSH, your IP only), 80 and 443. Do NOT open 5432.
- Give it a fixed public IP (Elastic IP / static IP).
- Install Docker: `curl -fsSL https://get.docker.com | sh`

## 2. Code and secrets
```sh
git clone -b claude/real-app-mvp https://github.com/yarinifrah12/savta-ops.git && cd savta-ops/deploy/aws
cp .env.example .env && nano .env   # fill POSTGRES_PASSWORD, AUTH_SECRET (openssl rand -hex 32), admin, mail
```
`.env` stays only on the server.

## 3. Start
```sh
docker compose up -d --build
docker compose logs -f app
```

## 4. Move the data from Render (once)
Render → masoudi-db → Connect → copy the **External Database URL**, then on the server:
```sh
RENDER_DB_URL='postgresql://…' sh import-from-render.sh
```
Check orders, customers and users on the new site.

## 5. Domain
LiveDNS advanced DNS: add **A** record `masoudi` → the server's public IP. Caddy issues the certificate once DNS points at the server.

## 6. Close Render (last)
Only after step 4 is checked: Render → masoudi → Settings → Delete/Suspend, then masoudi-db.

## Backups
- `backup` container writes `deploy/aws/backups/savta-YYYYMMDD-HHMM.dump` every day, keeps `BACKUP_KEEP_DAYS` (default 400).
- Copy them off the server too (e.g. an S3 bucket with `aws s3 sync backups s3://<bucket>/savta/`, in cron).
- Restore: `sh restore.sh backups/<file>.dump`.

## Update to a new version
```sh
git pull && docker compose up -d --build app
```

## Off-site backup copy (S3)
Bucket `savta-masoudi-backups-<account>` in il-central-1: private, objects expire after 400 days. The server role
has an inline policy `savta-backups-put` allowing only `s3:PutObject` into it. Set `OFFSITE_BUCKET=` in `.env` and add
`/etc/cron.d/savta-offsite`: `30 * * * * root /opt/savta/savta-ops/deploy/aws/offsite-backup.sh >> /var/log/savta-offsite.log 2>&1`.
