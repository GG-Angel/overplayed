# Next.js and Better Auth, phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the API's own Spotify login with Better Auth inside a Next.js server that hosts the current React app and forwards Spotify tokens to a stateless Python API.

**Architecture:** Next.js replaces Caddy in the `web` container. It serves Better Auth at `/api/auth/*`, proxies other `/api/*` requests to Python with a bearer token, and serves the existing React Router app from a client-only catch-all page. Python identifies users by asking Spotify's `/me` and caching the answer.

**Tech Stack:** Next.js 16.5, Better Auth 1.7.32, Prisma 7.10, React 19, React Router 7, Vitest, Playwright, FastAPI, spotipy, Redis, Postgres 18, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-25-nextjs-better-auth-design.md`

## Global Constraints

- No code comments and no new docstrings. Correct existing docstrings that become wrong.
- No backwards-compatibility code. Delete what is replaced.
- KISS: no hardening for rare failures beyond what the spec asks for.
- `better-auth` and `auth` at exactly `1.7.32`; `prisma`, `@prisma/client` and `@prisma/adapter-pg` at `^7.10.1`, never 8; `next` at `^16.5.3`; TypeScript stays at `~7.0.2`.
- Better Auth tables live in the Postgres schema `auth`, managed only by Prisma. Python and Alembic never touch it. No new Alembic revision.
- Spotify tokens never reach browser code and are never logged. Python never accepts a user ID from the proxy.
- Local development is `http://127.0.0.1:5173` for the web app and `http://127.0.0.1:8080` for the API. Never `localhost`.
- Automated tests never call Spotify.
- API checks, from `apps/api`: `uv run ruff check . && uv run ruff format --check . && uv run ty check` and `uv run pytest`.
- Web checks, from `web`: `bun run check`, `bun run typecheck`, `bun run test`, and `bun run test:e2e` where a task says so. Set `NEXT_TELEMETRY_DISABLED=1`.
- Commits follow the repo's style (`feat(web): …`, `refactor(api): …`) and end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push.

## Review Focus

1. A Postgres password containing `/`, `+`, `@` or `%` (typical of `openssl rand -base64`): Prisma and the app still connect. Task 4.
2. An API path with an encoded email (`/api/queue/users/a%40x.com`): reaches Python still encoded, with its query string. Task 5.
3. A visitor who sends their own `X-Forwarded-For` or `Authorization`: neither reaches Python. Task 5.
4. The sign-in request itself fails (rate limited, server error, offline): the visitor lands on `/access` with the `no_access` message instead of staying on "Redirecting to login...". Task 6.
5. A bearer header that is empty or uses another scheme: Python answers 401, not 500. Task 2.

## File Structure

```
web/
  next.config.ts, postcss.config.mjs, prisma.config.ts
  prisma/schema.prisma, prisma/migrations/
  src/app/                 Next.js routes only
    layout.tsx             metadata, global CSS, #root
    [[...path]]/page.tsx   catch-all page
    api/auth/[...all]/route.ts
    api/[...path]/route.ts
  src/spa/                 App.tsx, AppProvider.tsx, Router.tsx (from src/app), ClientApp.tsx
  src/views/               from src/pages, which Next.js would treat as routes
  src/server/              database-url.ts, auth.ts, spotify-token.ts, proxy.ts (server-only code)
  src/server/generated/    Prisma client, git-ignored
```

---

### Task 1: The worker stops ending sessions

**Files:**
- Modify: `apps/api/src/services/queue/processor.py`, `apps/api/src/worker.py`
- Test: `apps/api/tests/queue/test_processor.py`, `apps/api/tests/queue/test_worker.py`

**Interfaces:**
- Produces: `QueueProcessor(requests, spotify, *, user_limit, daily_add_limit, access_duration, poll_interval, recheck_delay, now_factory)`. The `session_terminator` parameter and the `SessionTerminator` protocol no longer exist.

- [ ] **Step 1:** Update both test files to the new constructor. Delete the fake terminators and any assertion that sessions were ended. Keep every assertion that a removed user's request becomes `expired`, and that one user's failure to expire does not stop the others; if that second case was only tested through a failing terminator, make `expire` fail instead.
- [ ] **Step 2:** Run `uv run pytest tests/queue/test_processor.py tests/queue/test_worker.py`. Expected: FAIL on the constructor signature.
- [ ] **Step 3:** Remove session handling from `QueueProcessor` and `_end_access` (which now only expires the request; correct its docstring). In `worker.py`, remove `Redis`, `RedisClient`, `build_redis_pool` and `build_spotify_cache`, so the worker opens no Redis connection.
- [ ] **Step 4:** Run the API checks. Expected: all pass.
- [ ] **Step 5:** Commit: `refactor(queue): stop ending sessions from the worker`

### Task 2: The API identifies users by bearer token

**Files:**
- Modify: `apps/api/src/services/spotify/{dependencies,cache,models,utils}.py`, `apps/api/src/core/{config,problems}.py`, `apps/api/src/{server,state}.py`, `apps/api/src/cache/client.py`, `apps/api/tests/conftest.py`, `infra/grafana/dashboards/overplayed.json` if it names auth routes
- Delete: `apps/api/src/routes/auth.py`, `apps/api/src/core/oauth.py`, `apps/api/src/cache/codec.py`, `apps/api/tests/test_session_cache.py`
- Test: `apps/api/tests/test_identity.py`

**Interfaces:**
- Produces: `Authorization: Bearer <Spotify access token>` on endpoints that need a user; the existing 401 `SessionExpiredError` otherwise. OpenAPI security scheme named `SpotifyAccessToken` (HTTP bearer).
- Produces: `SpotifyCache.get_user_id(access_token: str) -> str | None` and `SpotifyCache.set_user_id(access_token: str, user_id: str) -> None`; `SpotifyConfig.identity_ttl: PositiveInt = 60 * 10`; `build_spotify_cache(redis, spotify)` without an encryption key.

- [ ] **Step 1:** Write `tests/test_identity.py`, driving `GET /api/users/me` through `build_app()` with FastAPI dependency overrides (see `tests/queue/test_routes.py`), the `redis_client` fixture, and a fake replacing `Spotify` in `src.services.spotify.dependencies`. Tests and assertions:
  - `test_requests_without_a_bearer_token_are_unauthorized`, parametrized over no header, `Bearer`, `Bearer ` and `Basic abc`: status 401, title `Missing or expired session.`, Spotify never called.
  - `test_the_token_owner_is_looked_up_once`: two requests with one token return 200 with that user's `id`, and `me` is called exactly once in total.
  - `test_tokens_are_not_stored_in_redis`: after a request with token `secret-token`, `secret-token` appears in no Redis key or string value; a key contains `sha256(b"secret-token").hexdigest()` and its TTL is in `1..600`.
  - `test_each_token_has_its_own_identity`: two tokens return their own users.
  - `test_rejected_tokens_are_unauthorized`, parametrized over `SpotifyException` with `http_status` 401 and 403: status 401, and nothing is cached.
  - `test_other_spotify_errors_are_not_unauthorized`: `http_status` 500 gives 500 (use `raise_server_exceptions=False`).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement in `dependencies.py` with `HTTPBearer(auto_error=False, scheme_name="SpotifyAccessToken")`. On an uncached token, call `me` in a thread, validate it as `CurrentUser`, and save both the user ID and the user profile, so `/users/me` needs one Spotify call.
- [ ] **Step 4:** Remove everything the spec's Python API section lists as removed, then everything left unused by that: the session models and `build_session_info`, `RedisClient` set methods, `get_oauth`, `get_encryption_key`, `InvalidRedirectError`, `LogoutFailedError`, `SPOTIFY_CLIENT_SECRET`, `scope`, `session_ttl`. Correct the docstrings on `encryption_key` and `debug`. Keep `SPOTIFY_CLIENT_ID` and `ENCRYPTION_KEY`.
- [ ] **Step 5:** Run the API checks. Expected: all pass. Do not regenerate `web/openapi.json`; Task 6 does that together with the code that uses it.
- [ ] **Step 6:** Commit: `feat(api)!: identify users by their Spotify access token`

### Task 3: The React app runs inside Next.js

**Files:**
- Create: `web/next.config.ts`, `web/postcss.config.mjs`, `web/src/app/layout.tsx`, `web/src/app/[[...path]]/page.tsx`, `web/src/spa/ClientApp.tsx`, `web/src/components/ui/SpotifyIcon.tsx`
- Move: `web/src/app/{App,AppProvider,Router}.tsx` to `web/src/spa/`; `web/src/pages/` to `web/src/views/`
- Modify: `web/package.json`, `web/bun.lock`, `web/vite.config.ts` (Vitest only; rename to `vitest.config.ts`), `web/tsconfig*.json`, `web/biome.json`, `web/playwright.config.ts`, `web/.gitignore`, `web/.env.example`, `web/src/lib/env.ts`, `web/src/index.css`, `.dockerignore`, `web/README.md`
- Delete: `web/index.html`, `web/src/main.tsx`, `web/src/assets/spotify.svg`, and the `@tailwindcss/vite` and `vite-plugin-svgr` packages

**Interfaces:**
- Produces: scripts `dev` (`next dev` on 127.0.0.1:5173), `build` (`next build` with `output: "standalone"`), and unchanged names for `typecheck`, `test`, `test:e2e`, `check`. `generate` and every script that needs generated code run orval first, as now.
- Produces: `NEXT_PUBLIC_CLOUDFLARE_SITE_KEY`, read as a literal `process.env.NEXT_PUBLIC_CLOUDFLARE_SITE_KEY` so Next.js inlines it.

- [ ] **Step 1:** Do the moves with `git mv` and commit them with fixed imports first, so history follows: `refactor(web): move app shell and pages out of Next.js route folders`. Web checks pass at this commit.
- [ ] **Step 2:** Point `playwright.config.ts` at the Next.js production build on port 4174 with `NEXT_PUBLIC_CLOUDFLARE_SITE_KEY=test-site-key`. Add `e2e/app.spec.ts`:
  - `a deep link opens its page`: `goto("/statistics")` shows "Redirecting to login..." or leaves for login, not "Page not found".
  - `an unknown path shows Page not found`: `goto("/nope/nothing")` shows that text.
  - `the page carries its metadata`: title `Overplayed`, the canonical link, the description and all four `og:` tags with the exact values from today's `index.html`.
- [ ] **Step 3:** Run `bun run test:e2e`. Expected: FAIL, no Next.js app yet.
- [ ] **Step 4:** Add Next.js. `layout.tsx` renders the metadata, `lang="en"`, the `<html>` background color `oklch(0.1822 0 0)`, and `<div id="root">`. `ClientApp.tsx` is the only `"use client"` file and loads `App` through `next/dynamic` with `ssr: false`, inside `StrictMode`. Set `experimental.useTypeScriptCli: true`, which is how Next.js 16.5 type-checks with TypeScript 7. Tailwind runs through `@tailwindcss/postcss`. Replace the single SVG import with a `SpotifyIcon` component that accepts `className`. Show the React Query devtools when `process.env.NODE_ENV === "development"`.
- [ ] **Step 5:** Rewrite `web/README.md`: keep the testing section, delete the Vite template text, add how to start development.
- [ ] **Step 6:** Run all web checks and `bun run test:e2e`; all existing Playwright tests pass unchanged. Start `bun run dev`, load `http://127.0.0.1:5173/access`, and confirm it renders styled with the Geist font and no console errors.
- [ ] **Step 7:** Commit: `feat(web): serve the React app from Next.js`

### Task 4: Better Auth with Prisma

**Files:**
- Create: `web/prisma/schema.prisma`, `web/prisma/migrations/`, `web/prisma.config.ts`, `web/src/server/{database-url,auth}.ts`, `web/src/app/api/auth/[...all]/route.ts`
- Modify: `web/package.json`, `web/bun.lock`, `web/.gitignore`, `web/.env.example`, `web/vitest.config.ts`
- Test: `web/src/server/{database-url,auth}.test.ts`, `web/src/server/test/` for the Postgres global setup

**Interfaces:**
- Produces: `buildDatabaseUrl(): string` from `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, ending in `?schema=auth`, with credentials percent-encoded. Used by both `prisma.config.ts` and the app.
- Produces: `auth`, the Better Auth instance, and `LOGIN_ERROR_PATH = "/access?error=no_access"` exported from `src/lib/constants.ts` for browser and server use.
- Produces: a Vitest `server` project (Node environment, `src/server/**/*.test.ts`) next to the jsdom one; both run with `bun run test`. Its global setup starts `postgres:18.4-alpine3.24` with Testcontainers and runs `prisma migrate deploy`.

- [ ] **Step 1:** Write `database-url.test.ts`: with password `p/w+@%:`, parsing the result with `new URL` and decoding gives the password back, `searchParams.get("schema")` is `auth`, and Prisma connects to the test database after its role's password is changed to that value.
- [ ] **Step 2:** Write `auth.test.ts`. Requests go to `auth.handler(new Request(...))`. `fetch` is stubbed so `https://accounts.spotify.com/api/token` and `https://api.spotify.com/v1/me` return fake data and anything else throws.
  - `a login creates a session that lasts one day`: sign-in with `{ provider: "spotify", callbackURL: "/", errorCallbackURL: LOGIN_ERROR_PATH }`, then the callback with its `state` and cookies, redirects to `/`; the session's `expiresAt` is 24 hours away within a minute.
  - `activity does not extend a session`: move the session's `createdAt`, `updatedAt` and `expiresAt` back 12 hours, call `getSession`, and `expiresAt` is unchanged.
  - `login asks Spotify for the app's scopes with PKCE`: the authorize URL has `code_challenge_method=S256`, a `state`, `redirect_uri` `http://127.0.0.1:5173/api/auth/callback/spotify`, and exactly the scopes `user-read-email user-library-read user-library-modify playlist-read-private playlist-modify-private playlist-modify-public`.
  - `a callback without the right state creates no session`, for a missing state, a wrong state, and a valid state without its cookie: the redirect's first `error` parameter is `no_access` on path `/access`, no session cookie is set, and the session table is empty.
  - `a failed login goes to the access page`, for `error=access_denied` and for `/me` answering 403: same redirect, no session.
  - `stored tokens are encrypted`: the account row's `accessToken` and `refreshToken` are set and contain neither fake token.
  - `a user without a display name is named by their Spotify ID`: `/me` with `display_name: null` stores the ID as the name.
  - `token endpoints are disabled`: `/get-access-token`, `/refresh-token` and `/account-info` return 404, with a valid session cookie.
- [ ] **Step 3:** Write a test that `prisma migrate deploy` run a second time exits 0, reports no pending migrations, and leaves the tables unchanged, and that the `public` schema stays empty.
- [ ] **Step 4:** Run `bun run test`. Expected: the new tests FAIL.
- [ ] **Step 5:** Implement the spec's Better Auth table: `prismaAdapter(prisma, { provider: "postgresql" })` with `new PrismaPg({ connectionString }, { schema: "auth" })`; `baseURL` from `APP_FRONTEND_URL`; `session: { expiresIn: 86400, disableSessionRefresh: true }`; `onAPIError.errorURL` set to `LOGIN_ERROR_PATH`; `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]`; provider option `disableDefaultScope: true` if needed to get exactly the scopes above. Generate models with `auth generate`, then the first migration, `init`, with `prisma migrate dev`. Commit both. The generated client goes to `src/server/generated/prisma` and is git-ignored; `bun run generate` and the scripts that need it run `prisma generate` too.
- [ ] **Step 6:** Confirm `env -i PATH="$PATH" HOME="$HOME" NEXT_PUBLIC_CLOUDFLARE_SITE_KEY=x bun run build` succeeds with no secrets, database or `.env` file. If creating `auth` during the build fails, create it on first use instead of adding placeholder secrets.
- [ ] **Step 7:** Run the web checks and `bun run test:e2e`. Commit: `feat(web): add Spotify login with Better Auth`

### Task 5: The API proxy

**Files:**
- Create: `web/src/server/{spotify-token,proxy}.ts`, `web/src/app/api/[...path]/route.ts`
- Modify: `web/.env.example`
- Test: `web/src/server/{spotify-token,proxy}.test.ts`

**Interfaces:**
- Consumes: `auth` from `src/server/auth.ts`.
- Produces: `getSpotifyAccessToken(headers: Headers): Promise<string | null>` and `proxyToApi(request: Request): Promise<Response>`. `API_URL` names the Python API, defaulting to `http://127.0.0.1:8080`.

- [ ] **Step 1:** Write `spotify-token.test.ts` against the test database, with `fetch` stubbed as in Task 4 (share the login helper):
  - no session gives `null`; a fresh token is returned decrypted with no call to Spotify;
  - an expired token is refreshed, the new one is returned, and a second call returns it without refreshing again;
  - a refresh answering 400 `invalid_grant` gives `null`.
- [ ] **Step 2:** Write `proxy.test.ts` with a real `node:http` server as the API, and `getSpotifyAccessToken` mocked:
  - method, body, status, response headers and the exact path `/api/queue/users/a%40x.com?x=1%202` arrive unchanged;
  - with a token, the API receives `Authorization: Bearer <token>`; without one, no `Authorization`, even if the browser sent one; never a `Cookie`;
  - `X-Forwarded-For` equals `CF-Connecting-IP` when that is present, and a browser-sent `X-Forwarded-For` never arrives;
  - a 307 with `Location` is returned as is, and its target is not requested;
  - the first NDJSON line is readable while the API still holds the response open;
  - aborting the request closes the API's connection;
  - an unreachable API gives 502.
- [ ] **Step 3:** Run `bun run test`. Expected: the new tests FAIL.
- [ ] **Step 4:** Implement. `getSpotifyAccessToken` reads the session, finds the account with `auth.api.listUserAccounts`, and calls `auth.api.getAccessToken` with that account's `id`; Better Auth 1.7 selects accounts by its own row ID, not by provider. A failure is logged without the token and gives `null`. `proxyToApi` uses `fetch` with `redirect: "manual"`, `signal: request.signal` and `duplex: "half"`, and asks the API for an uncompressed response. The route file exports the methods the API uses, all as `proxyToApi`, and never caches.
- [ ] **Step 5:** Run the web checks. Then build and start the production server against a small streaming server as `API_URL`, and confirm with `curl -N --compressed` that the first line arrives early.
- [ ] **Step 6:** Commit: `feat(web): proxy API requests with the user's Spotify token`

### Task 6: The app logs in and out through Better Auth

**Files:**
- Create: `web/src/features/session/auth/authClient.ts`
- Modify: `web/openapi.json`, `web/src/features/session/auth/{useAuth.ts,ProtectedRoute.tsx}`, `web/e2e/{fixtures,access.spec}.ts`
- Test: `web/e2e/auth.spec.ts`, `web/src/features/session/auth/ProtectedRoute.test.tsx`

**Interfaces:**
- Consumes: `LOGIN_ERROR_PATH`; the API's OpenAPI document from Task 2.
- Produces: `authClient`. `useAuth()` keeps its current return shape.

- [ ] **Step 1:** Regenerate `web/openapi.json` from `apps/api` with `uv run python -m src.openapi`. Confirm the auth routes are gone and the scheme is `SpotifyAccessToken`.
- [ ] **Step 2:** Write `e2e/auth.spec.ts`, with `/api/auth/**` answered by the fixtures:
  - `logging in sends the visitor to Spotify`: the sign-in body is `{ provider: "spotify", callbackURL: "/", errorCallbackURL: "/access?error=no_access" }` and the browser requests the returned Spotify URL. Update the last step of the existing access test the same way.
  - `a protected page starts login once`: opening `/playlists` while signed out sends exactly one sign-in request.
  - `a failed sign-in request goes to the access page`, for a 429 and for an aborted request: the "You don't have access yet" notice shows.
  - `logging out shows the login button`: from a signed-in state, sign-out is requested once, and "Log in" appears.
- [ ] **Step 3:** Write `ProtectedRoute.test.tsx`: rendered in `StrictMode` with a mocked `useAuth` that is unauthorized, `login` is called exactly once, including after a rerender with a new `login` function.
- [ ] **Step 4:** Run both. Expected: FAIL.
- [ ] **Step 5:** Implement. Keep the `pagehide` handling of `hasRequestedAccess`. Logout still refreshes the user, playlists and stats queries; use `resetQueries` if invalidating leaves the old user on screen.
- [ ] **Step 6:** Run all web checks and `bun run test:e2e`. Commit: `feat(web): log in and out through Better Auth`

### Task 7: Containers, configuration and docs

**Files:**
- Modify: `web/Dockerfile`, `compose.yaml`, `compose.override.yaml`, `.env.example`, `web/.env.example`, `.dockerignore`, `TODO.md`, `web/README.md`
- Delete: `infra/caddy/`

**Interfaces:**
- Consumes: `web` standalone output, `web/prisma`, `web/prisma.config.ts`, and the variables from Tasks 3 to 5.
- Produces: Dockerfile targets `migrate-auth` and `web` (last, the default); image `ghcr.io/gg-angel/overplayed-migrate-auth:latest`.

- [ ] **Step 1:** Rewrite `web/Dockerfile` with a Node.js 24 Alpine runtime. The `web` target listens on `0.0.0.0:8080` as a non-root user. The `migrate-auth` target contains only what `prisma migrate deploy` needs and must work with no internet access: Prisma's schema engine and OpenSSL are in the image.
- [ ] **Step 2:** Update `compose.yaml`: a Postgres health check using `pg_isready -h 127.0.0.1` with the configured user and database; one-shot `migrate-auth` and `migrate-api` (`alembic upgrade head`, API image), each `restart: "no"`, waiting for Postgres to be healthy, on the `internal` network; `web` waits for `migrate-auth` to complete; `api` and `worker` wait for `migrate-api` to complete; `worker` no longer depends on Redis. `web` gets only `APP_FRONTEND_URL`, `BETTER_AUTH_SECRET`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, the five `POSTGRES_*` variables and `API_URL=http://api:8080`; `migrate-auth` gets only the `POSTGRES_*` ones. Neither uses `env_file`. Remove the Caddy volumes.
- [ ] **Step 3:** Update `compose.override.yaml`: build targets for `web`, `migrate-auth` and `migrate-api`; the renamed site key argument; `web` published on `127.0.0.1:5173` instead of 8080, and `api` on `127.0.0.1:8080`, so `next dev` can replace the `web` container.
- [ ] **Step 4:** Add an empty `BETTER_AUTH_SECRET=` to `.env.example`, with `# Generate with: openssl rand -base64 32` on the line above it: Compose reads a comment after an empty value as the value. Remove the completed CSRF item from `TODO.md`. Document in `web/README.md` how to run the app locally and how to change the auth tables (`auth generate`, then `prisma migrate dev`). Remove leftover Caddy and Vite references.
- [ ] **Step 5:** Test the real stack under its own project name with throwaway volumes, made-up credentials (including a Postgres password with `/`, `+` and `@`) in an env file in the scratchpad, and free ports. Do not touch the user's containers, volumes or `.env`. Confirm:
  - both migrations exit 0, and again on a second `up`; the schema `auth` holds Better Auth's five tables including `_prisma_migrations`; `public` holds the Alembic ones;
  - `/`, `/access` and `/playlists` return the page; `/api/health` returns `"ok!"`; `/api/queue/overview` returns 200; `/api/users/me` returns 401;
  - `POST /api/auth/sign-in/social` returns a `https://accounts.spotify.com/authorize` URL, and `/api/auth/callback/spotify?code=x&state=y` redirects to `/access` with `no_access`;
  - `POST /api/auth/get-access-token` returns 404;
  - with the Postgres credentials broken, `migrate-auth` fails and `web` does not start.
  Then remove only that project's containers, volumes and images.
- [ ] **Step 6:** Commit: `feat: run Next.js and migrations in Compose`
