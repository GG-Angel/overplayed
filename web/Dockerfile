FROM oven/bun:1.3.13-alpine AS build

WORKDIR /app

COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile

COPY web/ ./

ARG VITE_APP_CLOUDFLARE_SITE_KEY
RUN bun run build

FROM caddy:2.11.9-alpine

COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
