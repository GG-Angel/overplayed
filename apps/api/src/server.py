from contextlib import asynccontextmanager
from importlib.metadata import version
from typing import Literal

from aiohttp import ClientSession
from fastapi import APIRouter, FastAPI
from fastapi.routing import APIRoute
from redis.asyncio import Redis
from slowapi.errors import RateLimitExceeded

from src.cache.client import RedisClient
from src.core.database import build_engine, build_sessionmaker
from src.core.limiter import handle_rate_limit_exceeded, limiter
from src.core.oauth import build_spotify_oauth
from src.core.redis import build_redis_pool
from src.routes import auth, playlists, previews, queue, stats, users
from src.routes.schemas import ErrorResponse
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

    try:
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
            try:
                yield
            finally:
                await queue_worker.stop()
    finally:
        await redis.aclose()
        await db_engine.dispose()
        await redis_pool.disconnect()


def build_app() -> FastAPI:
    app = FastAPI(
        title="Overplayed API",
        version=version("api"),
        lifespan=lifespan,
        openapi_url="/api/openapi.json" if settings.app_debug else None,
        docs_url="/api/docs" if settings.app_debug else None,
        redoc_url=None,
        generate_unique_id_function=_operation_id,
    )

    # rate limiting
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, handle_rate_limit_exceeded)  # pyright: ignore[reportArgumentType] # ty:ignore[invalid-argument-type]

    rate_limited = APIRouter(
        responses={429: {"model": ErrorResponse, "description": "Rate limit exceeded."}}
    )

    rate_limited.include_router(auth.router, prefix="/auth", tags=["auth"])
    rate_limited.include_router(users.router, prefix="/users", tags=["users"])
    rate_limited.include_router(
        playlists.router, prefix="/playlists", tags=["playlists"]
    )
    rate_limited.include_router(previews.router, prefix="/previews", tags=["previews"])
    rate_limited.include_router(stats.router, prefix="/stats", tags=["stats"])
    rate_limited.include_router(queue.router, prefix="/queue", tags=["queue"])

    root = APIRouter(prefix="/api")
    root.include_router(rate_limited)

    @root.get("/health", tags=["health"])
    def health_check() -> Literal["ok!"]:
        return "ok!"

    app.include_router(root)

    return app


def _operation_id(route: APIRoute) -> str:
    return route.name
