from contextlib import asynccontextmanager
from typing import Literal

from aiohttp import ClientSession
from fastapi import APIRouter, FastAPI, Response, status
from redis.asyncio import Redis
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from src.cache.client import RedisClient
from src.core.database import build_engine, build_sessionmaker
from src.core.limiter import limiter
from src.core.oauth import build_spotify_oauth
from src.core.redis import build_redis_pool
from src.routes import auth, playlists, previews, queue, stats, users
from src.services.queue import (
    build_email_service,
    build_queue_repository,
    build_queue_service,
    build_queue_worker,
)
from src.services.queue.spotify import (
    build_spotify_token_provider,
    build_spotify_user_manager,
    build_spotify_user_validator,
)
from src.services.spotify.cache import build_spotify_cache
from src.services.turnstile import TurnstileVerifier
from src.settings import APP_STATE_KEY, settings
from src.state import State


@asynccontextmanager
async def lifespan(app: FastAPI):
    db_engine = build_engine(settings)
    db_sessionmaker = build_sessionmaker(db_engine)
    redis_pool = build_redis_pool(settings)
    oauth = build_spotify_oauth()

    redis = Redis(connection_pool=redis_pool)

    async with ClientSession() as session:
        token_provider = build_spotify_token_provider(session, redis)
        queue_service = build_queue_service(
            build_spotify_user_manager(session, redis, token_provider),
            await build_spotify_user_validator(session),
            build_email_service(redis),
            build_queue_repository(redis),
            build_spotify_cache(RedisClient(redis), settings),
            redis,
        )
        queue_worker = build_queue_worker(queue_service)

        app.state[APP_STATE_KEY] = State(
            settings=settings,
            session=session,
            db_engine=db_engine,
            db_sessionmaker=db_sessionmaker,
            redis_pool=redis_pool,
            oauth=oauth,
            queue_service=queue_service,
            turnstile_verifier=TurnstileVerifier(
                session, settings.cloudflare_turnstile_secret
            ),
        )

        await token_provider.seed_token(settings.spotify_refresh_token)
        queue_worker.start()

        yield

        await queue_worker.stop()

    await redis.aclose()
    await db_engine.dispose()
    await redis_pool.disconnect()


def build_app() -> FastAPI:
    app = FastAPI(lifespan=lifespan)

    # rate limiting
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # pyright: ignore[reportArgumentType] # ty:ignore[invalid-argument-type]

    root = APIRouter(prefix="/api")

    root.include_router(auth.router, prefix="/auth", tags=["auth"])
    root.include_router(users.router, prefix="/users", tags=["users"])
    root.include_router(playlists.router, prefix="/playlists", tags=["playlists"])
    root.include_router(previews.router, prefix="/previews", tags=["previews"])
    root.include_router(stats.router, prefix="/stats", tags=["stats"])
    root.include_router(queue.router, prefix="/queue", tags=["queue"])

    @root.get("/health")
    def handle_healthcheck() -> Literal["ok!"]:
        return "ok!"

    @root.get("/favicon.ico")
    def handle_favicon() -> Response:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    app.include_router(root)

    return app
