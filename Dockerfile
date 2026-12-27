# One image for the ordering app (apps/web). Used by deploy/aws/docker-compose.yml on our own server.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --prod=false && pnpm --filter @savta/web build
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
# applies migrations, runs the (idempotent) seed, then starts Next.js
CMD ["pnpm", "--filter", "@savta/web", "render-start"]
