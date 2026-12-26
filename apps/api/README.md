# Overplayed API

The Overplayed backend. It has two processes:

- **API:** a FastAPI app that serves playlists, track previews, swipes, stats and access requests.
- **Worker:** gives and removes access to the Spotify app, and sends the access emails.

Both use Postgres. The API also uses Redis for caching and rate limits.

## Setup

You need [uv](https://docs.astral.sh/uv/) and Docker.

In the root folder, copy `.env.example` to `.env` and fill it in. Then, in this folder, run:

```sh
uv sync
```

## Running the app

```sh
docker compose up -d --build api worker
```

This also runs the database migrations. Run it again after changing the code.

| URL                                          | What it shows                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------ |
| <http://127.0.0.1:8080/api/docs>             | API docs                                                                       |
| <http://127.0.0.1:1080/mockserver/dashboard> | Requests to MockServer, which stands in for Resend and Spotify user management |

To run the web app too, see the [web README](../../web/README.md).

## Testing

| Command              | What it runs                                    |
| -------------------- | ----------------------------------------------- |
| `uv run pytest`      | All tests. Needs Docker, for Postgres and Redis |
| `uv run ruff check`  | Linting                                         |
| `uv run ruff format` | Formatting                                      |
| `uv run ty check`    | Type checks                                     |

## Changing the API

The web app's client is generated from `web/openapi.json`. After changing a route or its models, update it:

```sh
uv run python -m src.openapi > ../../web/openapi.json
```

## Changing the tables

Alembic manages the tables in `src/database/schemas.py`. The auth tables belong to the web app.

1. Update the models.
2. Start the backend, then create a migration with the Postgres values from the root `.env`:

   ```sh
   DATABASE_URL=postgresql://user:password@127.0.0.1:5432/db uv run alembic revision --autogenerate -m "<change>"
   ```

3. Check the new file in `alembic/versions`, then commit it with the models.

## More

- [Spotify user management API](../../docs/spotify-user-management-api.md): how the undocumented API behind the worker behaves.
