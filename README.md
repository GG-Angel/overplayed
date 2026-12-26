# Overplayed

<p align="center">
  <a href="https://overplayed.gaelangel.com">
    <img src="docs/overplayed-tagline.png" alt="Your playlist is bloated. Swipe the dead weight away." />
  </a>
</p>

[![Release](https://github.com/GG-Angel/overplayed/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/GG-Angel/overplayed/actions/workflows/release.yml)
[![Version](https://img.shields.io/github/v/release/GG-Angel/overplayed)](https://github.com/GG-Angel/overplayed/releases/latest)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Foverplayed.gaelangel.com)](https://overplayed.gaelangel.com)

Tinder for your Spotify playlists. Swipe right to keep, left to cut.

| ![Playlist selection page](docs/overplayed-playlists.png) | ![Swiping right on a track while its preview plays](docs/overplayed-swipe.png) | ![Removed tracks scattered around the completion message](docs/overplayed-complete.png) |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |

## How it works

1. **Pick a playlist.** Any of your playlists works, including Liked Songs.
2. **Swipe through it.** A 30-second preview plays for each track.
3. **Confirm the cuts.** Review them, back them up if you want, and delete them all at once.

> [!NOTE]
> Spotify limits the app to 5 users at a time, so you need to [request access](https://overplayed.gaelangel.com/access) before logging in. Access lasts 24 hours.

## Running locally

**Prerequisites:** Docker and a [Spotify app](https://developer.spotify.com/dashboard).

1. Add this redirect URI to your Spotify app:

   ```text
   http://127.0.0.1:5173/api/auth/callback/spotify
   ```

2. Copy the example environment file, then fill in `.env`:

   ```sh
   cp .env.example .env
   ```

3. Start everything:

   ```sh
   docker compose up -d --build
   ```

4. Open <http://127.0.0.1:5173>.

> [!IMPORTANT]
> Use `127.0.0.1`, not `localhost`. Spotify login doesn't work on `localhost`.

## Development

| Folder                           | Contents                                           |
| -------------------------------- | -------------------------------------------------- |
| [`web`](web/README.md)           | Next.js app, Spotify login and API proxy           |
| [`apps/api`](apps/api/README.md) | FastAPI backend and the worker that manages access |
| `infra`                          | Grafana, Prometheus and MockServer configuration   |
| `docs`                           | Design documents and notes on Spotify's API        |

The `web` and `apps/api` READMEs cover development setup, tests and database migrations.
