FROM node:24-alpine AS build

COPY --from=oven/bun:1.3.13-alpine /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app

COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile

COPY web/ ./

ARG NEXT_PUBLIC_CLOUDFLARE_SITE_KEY
RUN NEXT_TELEMETRY_DISABLED=1 bun run build

FROM node:24-alpine AS migrate-auth

RUN apk add --no-cache openssl

WORKDIR /app

COPY --from=build /app/node_modules/prisma/package.json /tmp/prisma.json
RUN npm install prisma@$(node -p "require('/tmp/prisma.json').version") && npm cache clean --force

COPY web/prisma.config.ts ./
COPY web/prisma ./prisma

USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:24-alpine AS web

WORKDIR /app

COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

ENV HOSTNAME=0.0.0.0 PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server.js"]
