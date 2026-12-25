from collections.abc import AsyncGenerator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from importlib.metadata import version
from typing import Literal

from aiohttp import ClientSession
from fastapi import APIRouter, FastAPI
from fastapi.routing import APIRoute
from fastapi_problem.handler import add_exception_handler

from src.core.config import Config
from src.core.database import build_engine, build_sessionmaker
from src.core.limiter import build_rate_limiter
from src.core.oauth import build_spotify_oauth
from src.core.problems import RateLimitedError, eh
from src.core.redis import build_redis_pool
from src.routes import auth, playlists, previews, queue, stats, users
from src.services.queue import build_queue_service
from src.services.queue.spotify.validator import build_spotify_user_validator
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

        try:
            async with ClientSession() as session:
                queue_service = build_queue_service(
                    db_sessionmaker,
                    await build_spotify_user_validator(session),
                    config.queue,
                    config.app,
                )

                app.state[APP_STATE_KEY] = State(
                    config=config,
                    session=session,
                    db_engine=db_engine,
                    db_sessionmaker=db_sessionmaker,
                    redis_pool=redis_pool,
                    rate_limiter=build_rate_limiter(
                        config.redis, enabled=not config.app.debug
                    ),
                    oauth=oauth,
                    queue_service=queue_service,
                    turnstile_verifier=TurnstileVerifier(
                        session, config.turnstile.secret.get_secret_value()
                    ),
                )

                yield
        finally:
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
