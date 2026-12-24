from collections.abc import AsyncGenerator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from importlib.metadata import version
from typing import Literal

from aiohttp import ClientSession
from fastapi import APIRouter, FastAPI
from fastapi.routing import APIRoute
from fastapi_problem.handler import add_exception_handler
from redis.asyncio import Redis

from src.cache.client import RedisClient
from src.core.config import Config
from src.core.database import build_engine, build_sessionmaker
from src.core.limiter import limiter
from src.core.oauth import build_spotify_oauth
from src.core.problems import RateLimitedError, eh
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
from src.state import APP_STATE_KEY, State

type Lifespan = Callable[[FastAPI], AbstractAsyncContextManager[None]]


def build_lifespan(config: Config) -> Lifespan:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        db_engine = build_engine(config.postgres)
        db_sessionmaker = build_sessionmaker(db_engine)
        redis_pool = build_redis_pool(config.redis)
        oauth = build_spotify_oauth(config.spotify, config.app)

        redis = Redis(connection_pool=redis_pool)

        try:
            async with ClientSession() as session:
                token_provider = build_spotify_token_provider(
                    session, redis, config.spotify, config.redis
                )
                queue_service = build_queue_service(
                    build_spotify_user_manager(
                        session, redis, token_provider, config.spotify, config.queue
                    ),
                    await build_spotify_user_validator(session),
                    build_email_service(redis, config.queue, config.app, config.resend),
                    build_queue_repository(redis),
                    build_spotify_cache(
                        RedisClient(redis), config.spotify, config.redis
                    ),
                    redis,
                    config.queue,
                )
                queue_worker = build_queue_worker(queue_service, config.queue)

                app.state[APP_STATE_KEY] = State(
                    config=config,
                    session=session,
                    db_engine=db_engine,
                    db_sessionmaker=db_sessionmaker,
                    redis_pool=redis_pool,
                    oauth=oauth,
                    queue_service=queue_service,
                    turnstile_verifier=TurnstileVerifier(
                        session, config.turnstile.secret.get_secret_value()
                    ),
                )

                await token_provider.seed_token(
                    config.spotify.refresh_token.get_secret_value()
                )
                queue_worker.start()
                try:
                    yield
                finally:
                    await queue_worker.stop()
        finally:
            await redis.aclose()
            await db_engine.dispose()
            await redis_pool.disconnect()

    return lifespan


def build_app(debug: bool = False, lifespan: Lifespan | None = None) -> FastAPI:
    app = FastAPI(
        title="Overplayed API",
        version=version("api"),
        lifespan=lifespan,
        openapi_url="/api/openapi.json" if debug else None,
        docs_url="/api/docs" if debug else None,
        redoc_url=None,
        generate_unique_id_function=_operation_id,
    )

    limiter.enabled = not debug
    app.state.limiter = limiter
    add_exception_handler(app, eh)

    rate_limited = APIRouter(
        responses={429: eh.generate_swagger_response(RateLimitedError)}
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
