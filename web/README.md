# Overplayed Web

## Development

Install the dependencies, then give the app a Cloudflare Turnstile site key:

```sh
bun install
cp .env.example .env.local
```

Set `NEXT_PUBLIC_CLOUDFLARE_SITE_KEY` in `.env.local`. Cloudflare's test key `1x00000000000000000000AA` always passes.

```sh
bun run dev
```

Open `http://127.0.0.1:5173`. Spotify does not accept `localhost`.

## Testing

| Command              | What it runs                                                                     |
| -------------------- | -------------------------------------------------------------------------------- |
| `bun run test`       | Vitest: components and hooks, in `src/**/*.test.tsx` next to the code they cover |
| `bun run test:watch` | The same, rerun on every change                                                  |
| `bun run test:e2e`   | Playwright: whole flows in Chromium against a production build, in `e2e/`        |

Before the first browser run, install Chromium with `bunx playwright install chromium`.

Browser tests never reach the real API, Spotify or Cloudflare. `e2e/fixtures.ts` answers every request with fake data typed by the generated API client.
