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

FROM ${NODE_IMAGE} AS production-dependencies

RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY prisma ./prisma
COPY prisma.config.ts ./
RUN DATABASE_URL=postgresql://juntae:build-only@localhost:5432/juntae?schema=public \
  node_modules/.bin/prisma generate

FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

COPY --from=production-dependencies /usr/local/bin/node /usr/local/bin/node
COPY --from=production-dependencies /app/ ./
COPY --from=builder /app/assets ./assets
COPY --from=builder --chown=1001:1001 /app/.next ./.next
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY deploy/start.mjs ./

USER 1001:1001

EXPOSE 3000

CMD ["node", "start.mjs"]
