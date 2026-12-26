# Overplayed Web

The Overplayed web app. Next.js serves the React app, handles Spotify login with Better Auth, and forwards API requests to the Python API.

## Setup

You need [Bun](https://bun.sh) and Docker.

### 1. Add the redirect URI to your Spotify app

```text
http://127.0.0.1:5173/api/auth/callback/spotify
```

### 2. Start the backend

In the root folder, copy `.env.example` to `.env` and fill it in. Then run:

```sh
docker compose up -d --build api worker
```

This also starts Postgres, Redis and MockServer, which stands in for Resend and Spotify's user management API. Verification links appear in its [dashboard](http://127.0.0.1:1080/mockserver/dashboard), under `POST /resend/emails`.

### 3. Configure the web app

In this folder, run:

```sh
bun install
cp .env.example .env.local
```

Then fill in `.env.local`:

| Variable                                                           | Value                                                             |
| ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Same as in the root `.env`                                        |
| `DATABASE_URL`                                                     | Use the Postgres user, password and database from the root `.env` |
| `NEXT_PUBLIC_CLOUDFLARE_SITE_KEY`                                  | `1x00000000000000000000AA`, a test key that always passes         |

The test key only works with Cloudflare's test secret, which `compose.override.yaml` sets for the API in place of the one in the root `.env`.

### 4. Create the auth tables

```sh
bunx --bun prisma migrate dev
```

## Running the app

```sh
bun run dev
```

Open <http://127.0.0.1:5173>. Don't use `localhost`, because Spotify login won't work there.

To run everything in containers instead, stop `bun run dev` and run `docker compose up -d --build`. Both use port 5173.

## Testing

| Command              | What it runs                                        |
| -------------------- | --------------------------------------------------- |
| `bun run test`       | Unit tests for components, hooks and server code    |
| `bun run test:watch` | The same, rerun on every change                     |
| `bun run test:e2e`   | Browser tests against a production build, in `e2e/` |

- **Unit tests** need Docker running, because the server tests use a real Postgres.
- **Browser tests** need Chromium. Install it once with `bunx playwright install chromium`.
- Browser tests use fake data from `e2e/fixtures.ts`. They never reach the real API, Spotify or Cloudflare.

## Changing the auth tables

Prisma manages Better Auth's tables, in the Postgres schema `auth`. If a Better Auth upgrade or a change to `src/server/auth.ts` affects them:

1. Update the models:

   ```sh
   bunx --bun auth generate
   ```

2. Create a migration:

   ```sh
   bunx --bun prisma migrate dev --name <change>
   ```

3. Commit `prisma/schema.prisma` and the new migration.
