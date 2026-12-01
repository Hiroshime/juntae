ARG NODE_IMAGE=node:22.23.5-trixie-slim

FROM ${NODE_IMAGE} AS dependencies

RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM ${NODE_IMAGE} AS builder

RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV DEFAULT_TIMEZONE=America/Sao_Paulo

COPY --from=dependencies /app/node_modules ./node_modules
COPY . .

RUN DATABASE_URL=postgresql://juntae:build-only@localhost:5432/juntae?schema=public \
  node_modules/.bin/prisma generate
RUN DATABASE_URL=postgresql://juntae:build-only@localhost:5432/juntae?schema=public \
  AUTH_SECRET=build-only-secret-with-at-least-32-characters \
  APP_URL=http://localhost:3000 \
  npm run build

FROM ${NODE_IMAGE} AS runner

RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs --no-create-home nextjs

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev \
  && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules/npm \
  && rm -f /usr/local/bin/npm /usr/local/bin/npx

COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts
RUN DATABASE_URL=postgresql://juntae:build-only@localhost:5432/juntae?schema=public \
  node_modules/.bin/prisma generate

COPY --from=builder --chown=nextjs:nodejs /app/assets ./assets
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/next.config.ts ./next.config.ts

USER nextjs

EXPOSE 3000

CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node_modules/.bin/next start"]
