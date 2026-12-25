# Overplayed Web

## Development

You need Bun and Docker. In the root folder, copy `.env.example` to `.env`, fill it in, then start the API, worker, Postgres and Redis:

```sh
docker compose up -d --build api worker
```

In this folder, install the dependencies and create the app's own configuration:

```sh
bun install
cp .env.example .env.local
```

Fill in `.env.local`. `DATABASE_URL` takes the Postgres credentials from the root `.env`, and Cloudflare's test key `1x00000000000000000000AA` always passes if the root `.env` has the test secret `1x0000000000000000000000000000000AA`. In the Spotify app, add the redirect URI `http://127.0.0.1:5173/api/auth/callback/spotify`.

Create the auth tables and start the app:

```sh
bunx --bun prisma migrate dev
bun run dev
```

Open `http://127.0.0.1:5173`. Spotify does not accept `localhost`.

To run the web app in a container too, use `docker compose up -d --build` instead of `bun run dev`. Both use port 5173.

## Changing the auth tables

Better Auth's tables live in the Postgres schema `auth`, and Prisma manages them. After a Better Auth upgrade or a change to `src/server/auth.ts` that alters them, update the models and create a migration:

```sh
bunx --bun auth generate
bunx --bun prisma migrate dev --name <change>
```

Commit both `prisma/schema.prisma` and the new migration.

## Testing

| Command              | What it runs                                                              |
| -------------------- | ------------------------------------------------------------------------- |
| `bun run test`       | Vitest: components, hooks and server code, next to the code they cover    |
| `bun run test:watch` | The same, rerun on every change                                           |
| `bun run test:e2e`   | Playwright: whole flows in Chromium against a production build, in `e2e/` |

`bun run test` needs Docker running, because the server tests use a real Postgres.

Before the first browser run, install Chromium with `bunx playwright install chromium`.

Browser tests never reach the real API, Spotify or Cloudflare. `e2e/fixtures.ts` answers every request with fake data typed by the generated API client.
