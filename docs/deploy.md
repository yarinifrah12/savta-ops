# Going live

The app is `apps/web` (Next.js + Postgres via Prisma). Everything secret is a server environment variable (see `apps/web/.env.example`).

## One-time setup
1. **Database:** create a Postgres database (recommended: Neon, region Frankfurt). Copy the pooled URL to `DATABASE_URL` and the direct URL to `DIRECT_DATABASE_URL`.
2. **Email for sign-in codes:** create a Resend account, verify the sending domain (DNS records on lee-bar), create an API key -> `RESEND_API_KEY`, and set `MAIL_FROM`.
3. **Hosting:** import the GitHub repo in Vercel with root directory `apps/web`. Build command: `pnpm vercel-build` (generates the client, applies migrations, seeds the catalog and the first admin, builds).
4. Set `AUTH_SECRET` (`openssl rand -base64 48`), `APP_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`.
5. **Staging first:** deploy to the Vercel preview URL, test, and get the owner's explicit approval.
6. **Domain:** add `order.lee-bar.co.il` in Vercel and create the CNAME it shows at the domain registrar. HTTPS is automatic.

## Local development
```
pnpm install
cp apps/web/.env.example apps/web/.env   # fill DATABASE_URL etc.
pnpm --filter @savta/web prisma:migrate
SEED_DEMO=1 pnpm --filter @savta/web seed
pnpm dev:web
```
Without `RESEND_API_KEY` (and not in production) sign-in codes are written to `apps/web/.dev-outbox`. In production the app refuses to start a sign-in without a mail provider: there are no fake codes.
