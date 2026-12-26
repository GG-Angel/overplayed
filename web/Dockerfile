FROM node:24-alpine AS build

COPY --from=oven/bun:1.3.13-alpine /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app

COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile
RUN mkdir /migrate && echo "allow-scripts=prisma,@prisma/engines" > /migrate/.npmrc
RUN npm install --prefix /migrate "prisma@$(node -p "require('prisma/package.json').version")"

COPY web/ ./

ARG NEXT_PUBLIC_CLOUDFLARE_SITE_KEY
RUN NEXT_TELEMETRY_DISABLED=1 bun run build

FROM node:24-alpine

WORKDIR /app

COPY --from=build /migrate /migrate
COPY web/prisma.config.ts /migrate/
COPY web/prisma /migrate/prisma

COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

ENV HOSTNAME=0.0.0.0 PORT=8080
USER 1000
EXPOSE 8080
CMD ["node", "server.js"]
