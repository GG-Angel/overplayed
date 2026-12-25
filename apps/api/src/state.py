from asyncio import Task
from typing import Annotated

from aiohttp import ClientSession
from fastapi import Depends, Request
from redis.asyncio import ConnectionPool
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from src.core.config import (
    AppConfig,
    Config,
    PreviewsConfig,
    SpotifyConfig,
)
from src.core.limiter import RateLimiter
from src.services.queue import QueueService
from src.services.spotify.stream import TrackStream, TrackStreamKey
from src.services.turnstile import TurnstileVerifier

APP_STATE_KEY = "state"


class State:
    def __init__(
        self,
        config: Config,
        session: ClientSession,
        db_engine: AsyncEngine,
        db_sessionmaker: async_sessionmaker[AsyncSession],
        redis_pool: ConnectionPool,
        rate_limiter: RateLimiter,
        queue_service: QueueService,
        turnstile_verifier: TurnstileVerifier,
    ):
        self.config = config
        self.session = session
        self.db_engine = db_engine
        self.db_sessionmaker = db_sessionmaker
        self.redis_pool = redis_pool
        self.rate_limiter = rate_limiter
        self.queue_service = queue_service
        self.turnstile_verifier = turnstile_verifier

        # for fetches that outlive the request that started them
        self.background_tasks: set[Task] = set()
        self.track_streams: dict[TrackStreamKey, TrackStream] = {}


def get_state(request: Request) -> State:
    return request.app.state[APP_STATE_KEY]


def get_app_config(state: Annotated[State, Depends(get_state)]) -> AppConfig:
    return state.config.app


def get_spotify_config(state: Annotated[State, Depends(get_state)]) -> SpotifyConfig:
    return state.config.spotify


def get_previews_config(
    state: Annotated[State, Depends(get_state)],
) -> PreviewsConfig:
    return state.config.previews


def get_rate_limiter(state: Annotated[State, Depends(get_state)]) -> RateLimiter:
    return state.rate_limiter


def get_session(state: Annotated[State, Depends(get_state)]) -> ClientSession:
    return state.session
