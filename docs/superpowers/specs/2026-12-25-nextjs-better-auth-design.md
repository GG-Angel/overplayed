# Next.js and Better Auth, phase 1

Status: approved.

## Why

The API runs its own Spotify login and sessions. The login `state` is only a redirect path, so the callback cannot tell whether the same browser started the login. We want a maintained library to own login, sessions and token refresh, and a frontend framework we can build on later.

Phase 1 moves auth. The current React app keeps running, client-side, inside Next.js. Phase 2 moves pages to Next.js where it helps, and gets its own design.

## Goals

- Better Auth handles Spotify login, sessions and token refresh, including `state` and PKCE.
- Next.js is the only public entry point. It forwards the user's Spotify access token to the Python API.
- Python holds no sessions or refresh tokens for the app's users.
- Spotify tokens never reach browser code.
- Pages look and behave as they do today, unless a section below says otherwise.

## Non-goals

- Server rendering, or replacing React Router. Page speed is a phase 2 concern.
- Ending sessions when the queue removes a user.
- Moving existing sessions over. Everyone logs in again once.
- Changing how the worker manages Spotify users or its own Spotify token.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Next.js in two phases (chosen)** | Auth ships first with little UI change. Two routers exist until phase 2. |
| Full Next.js rewrite at once | No in-between state, but auth waits for every page to move. |
| Better Auth on a small Bun server, keeping Vite | Least work for the same auth gains, but no path to server rendering. |
| Fix the FastAPI login in place | Smallest change, but we keep owning auth code. |

## Overview

```
Browser ──> web (Next.js, :8080)
              /api/auth/*   Better Auth ──> Postgres, schema "auth"
              /api/*        proxy ────────> api (Python, private) ──> Spotify
              /*            the current React app
```

Next.js replaces Caddy in the `web` container and keeps its published port. The API stays unpublished in production, so it is reachable only from the Compose networks. The proxy is a route handler, not a Next.js rewrite, because it has to look up a token for each request.

## Better Auth

| Setting | Value |
|---|---|
| Provider | Spotify only, with the scopes now in `SpotifyConfig.scope` |
| Storage | The existing Postgres database, in a schema named `auth`, through Better Auth's Prisma adapter |
| Prisma version | 7, for `prisma`, `@prisma/client` and `@prisma/adapter-pg`. Prisma 8 is out, but Better Auth 1.7.32's adapter only accepts 5 to 7 |
| `account.encryptOAuthTokens` | `true`. The default is `false` |
| Session length | 1 day from login, not extended by activity. Today it is 2 days |
| `disabledPaths` | At least `/get-access-token`, `/refresh-token` and `/account-info`. The first two would return Spotify tokens to browser code. Server-side calls still work |
| Client IP header | `CF-Connecting-IP`, for its built-in rate limits |
| User name | Spotify's display name, or the Spotify ID when it is empty. Better Auth requires a name and Spotify allows none |
| Failed logins | All go to `/access` and show the existing `no_access` message, including `state` failures |

The existing `users` table is unrelated and does not change.

When a session ends, by logout or expiry, the user's encrypted Spotify tokens stay in Postgres until their next login replaces them. Today they are deleted at logout, or expire with the session. This is Better Auth's default and was chosen over a custom cleanup hook.

Prisma only manages the `auth` schema. That needs two settings: `?schema=auth` on the connection URL, which Prisma's CLI uses, and `schema: "auth"` on the `PrismaPg` adapter, which the app uses.

### Migrations

Each side migrates its own tables, in a Compose service that runs once and exits:

| Service | Command | Must finish before |
|---|---|---|
| `migrate-auth` | `prisma migrate deploy`. It also creates the `auth` schema | `web` starts |
| `migrate-api` | `alembic upgrade head` | `api` and `worker` start |

Both wait for Postgres to be healthy, which needs a new health check on the `postgres` service. If a migration fails, the services that depend on it do not start.

`migrate-api` uses the API image. `migrate-auth` needs Prisma's CLI and the migration files, which the production `web` image leaves out, so it is a second target in the web Dockerfile, published as its own image. The CLI is installed in that image, not downloaded at startup.

Better Auth's `auth migrate` does not support Prisma. Its CLI is used during development instead: `auth generate` writes the Better Auth models to `schema.prisma`, then `prisma migrate dev` creates the migration. Both files are committed. Repeat this when a Better Auth upgrade or config change alters its tables.

Alembic only manages the default schema, so it ignores the `auth` tables. This release adds no Alembic revision.

## Proxy

For each `/api/*` request outside `/api/auth/*`:

1. Drop any `Authorization` header and cookies sent by the browser.
2. If there is a valid session, get its Spotify access token, refreshing it if needed, and send it as `Authorization: Bearer`.
3. Without a session, forward the request with no token. Public endpoints work, and Python answers 401 on the others.

It must also:

- set `X-Forwarded-For` from `CF-Connecting-IP`, as Caddy does. Otherwise all visitors share one rate limit;
- stream responses as they arrive, for playlist tracks;
- pass redirects through without following them, for email verification links;
- cancel the request to Python when the browser disconnects.

### Refreshing tokens

Better Auth's `getAccessToken` refreshes an expired token. If it fails for any reason, the proxy forwards the request without a token. Public endpoints and email verification links keep working. On the others, Python answers 401 and the app starts a new login, as it does today for an expired session.

Two cases are accepted to keep this simple:

- During a Spotify outage, a user whose token has expired is sent to log in instead of seeing an error.
- Parallel requests can refresh at the same time. If Spotify issues a new refresh token and rejects the old one, the slower request fails and the user may have to log in again.

## Python API

**Identity.** Endpoints that need a user read the bearer token. Python asks Spotify's `/me` who it belongs to, and caches the user ID in Redis for 10 minutes under a SHA-256 hash of the token. It never accepts a user ID from the proxy, and never stores or logs the token.

**Spotify errors.** If the `/me` identity check returns 401 or 403, Python answers with the existing 401, `SessionExpiredError`. Errors from other Spotify calls behave as they do today.

A user removed from the Spotify app needs no special handling: the 401 starts a new login, that login fails, and they land on `/access` with the existing `no_access` message. This happens when Python next checks their identity with Spotify. Until then, up to 10 minutes, they stay logged in and can still see cached data, and anything that calls Spotify shows a generic error.

**Cached data.** Logging out no longer clears the user's cached profile, playlists and tracks. They expire within 2 hours, and only that user's token can read them.

**Removed**

- The auth routes, `core/oauth.py`, and session storage and encryption in `SpotifyCache`.
- `SPOTIFY_CLIENT_SECRET`, `scope` and `session_ttl` from `SpotifyConfig`. `SPOTIFY_CLIENT_ID` stays, because the worker uses it.
- Session handling in the worker, which then no longer needs Redis. Removing a user from Spotify and marking the request `expired` do not change.

`ENCRYPTION_KEY` stays for the worker's Spotify token. The OpenAPI schema changes from a session cookie to a bearer token and loses the auth routes, so the generated client is rebuilt.

## Frontend

- One catch-all page loads the current app with server rendering off. React Router keeps every route and the warning shown when leaving a swipe session.
- `useAuth` logs in and out through Better Auth's client. Login still returns to `/`, and the profile still comes from `/api/users/me`.
- `ProtectedRoute` must start login only once per visit. Better Auth allows 3 sign-in requests per 10 seconds.
- The page title, metadata, fonts and files in `public/` carry over.

## Configuration and local development

| Variable | Change |
|---|---|
| `BETTER_AUTH_SECRET` | New |
| `APP_FRONTEND_URL` | Also used as Better Auth's base URL |
| `API_URL` | New. Where the proxy finds the Python API |
| `DATABASE_URL` | New. The Postgres connection for the web app, the Python API and both migrations, built in `compose.yaml` from `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`, so the password must be URL-safe. Replaces `POSTGRES_HOST` and `POSTGRES_PORT` |
| `VITE_APP_CLOUDFLARE_SITE_KEY` | Becomes `NEXT_PUBLIC_CLOUDFLARE_SITE_KEY`, still set at build time |

Compose passes `web` only the variables it needs, not the whole `.env` file. The web image builds without secrets or a database. The build runs `prisma generate`, so the Prisma config must not require the database URL at that point.

Local development applies the auth migrations with `prisma migrate dev`. It stays on `http://127.0.0.1:5173`, with the API published on port 8080. Spotify does not accept `localhost`.

## Testing

- **Auth:** a callback with a missing or wrong `state` creates no session. Stored tokens are encrypted. The disabled paths return 404.
- **Proxy:** a successful refresh, a failed refresh on public and user endpoints, header handling, redirects, and streaming that delivers the first line before the response ends.
- **API:** identity lookup and caching, a 401 and a 403 from `/me`, and requests without a token.
- **Browser:** the existing Playwright tests run against the Next.js production build, with login updated.

Automated tests never call Spotify. Before release, check these by hand with a real account:

1. Login, and a refresh after the access token expires. Spotify documents Basic authentication for its token endpoint, while Better Auth sends the client secret in the request body by default.
2. A request from a user removed from the Spotify app. We expect a 403, but the Spotify pages we checked do not state it. They should end up on `/access`.

## Release

The repo currently has no CI or deploy workflow, so these steps are manual. Rebuilding the pipeline is out of scope.

1. Record the digests of the running `web` and `api` images. Compose uses `:latest`, so nothing else identifies them for a rollback.
2. Add `<APP_FRONTEND_URL>/api/auth/callback/spotify` to the Spotify app, plus the `127.0.0.1:5173` version for development. Keep the old callback for now.
3. Set `BETTER_AUTH_SECRET`. If the Postgres password is not URL-safe, change it in Postgres and in `.env`.
4. Build and publish the `web`, `migrate-auth` and `api` images, passing `NEXT_PUBLIC_CLOUDFLARE_SITE_KEY` to `web`.
5. Deploy with Compose. The migrations run before the services that need them.
6. Once stable, remove the old callback from Spotify.

To roll back, redeploy the recorded images with the previous Compose file, keeping `SPOTIFY_CLIENT_SECRET`, `POSTGRES_HOST` and `POSTGRES_PORT` set. The `auth` tables do not affect the old version and can stay.

## Left to the builder

- File layout, and how SVG icons are loaded.
- The Node.js base image. The Next.js build must work without Caddy.
- Type checking. The repo uses TypeScript 7, which Next.js 16.5 supports through its experimental `useTypeScriptCli` option.
- Removing leftovers: the Caddyfile and its volumes, unused Vite setup (Vitest still needs Vite), the completed item in `TODO.md`, and outdated README text.
