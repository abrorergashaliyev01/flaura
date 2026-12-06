# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------------------
# Multi-stage image for the Gul Platform web app, outbox worker and migrations.
#
#   app       -> minimal Next.js standalone server (node .next/standalone/server.js)
#   worker    -> outbox/media-cleanup worker (tsx, needs the TypeScript sources)
#   migrator  -> one-shot `prisma migrate deploy`
# ---------------------------------------------------------------------------
ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    # `prisma generate` runs from npm's postinstall; provide a harmless
    # placeholder so the config file can be evaluated during dependency install.
    DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---------------------------------------------------------------------------
# Dependencies (cached on package manifests only)
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
# The postinstall hook generates the Prisma client, which needs the schema.
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

# ---------------------------------------------------------------------------
# Build the Next.js production bundle
# ---------------------------------------------------------------------------
FROM deps AS builder
COPY . .

# Placeholder values only: the image never contains real credentials, and all
# runtime configuration is injected by the orchestrator.
ENV NODE_ENV=production \
    DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    BASE_DOMAIN=build.invalid \
    PUBLIC_SCHEME=https

RUN npx prisma generate && npx next build

# ---------------------------------------------------------------------------
# Runtime web server
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    LOCAL_STORAGE_DIR=/app/var/uploads

RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs --home /app nextjs \
    && mkdir -p /app/var/uploads \
    && chown -R nextjs:nodejs /app/var

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]

# ---------------------------------------------------------------------------
# Outbox + media cleanup worker
# ---------------------------------------------------------------------------
FROM deps AS worker
COPY . .
RUN npx prisma generate
ENV NODE_ENV=production
CMD ["npx", "tsx", "src/worker.ts"]

# ---------------------------------------------------------------------------
# Database migrations (one-shot container)
# ---------------------------------------------------------------------------
FROM deps AS migrator
COPY prisma ./prisma
COPY prisma.config.ts ./
ENV NODE_ENV=production
CMD ["npx", "prisma", "migrate", "deploy"]
