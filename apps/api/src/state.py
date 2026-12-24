from asyncio import Task
from typing import Annotated

from aiohttp import ClientSession
from fastapi import Depends, Request
from redis.asyncio import ConnectionPool
from spotipy import SpotifyOAuth
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from src.services.queue import QueueService
from src.services.spotify.stream import TrackStream, TrackStreamKey
from src.services.turnstile import TurnstileVerifier
from src.settings import APP_STATE_KEY, Settings


class State:
    def __init__(
        self,
        settings: Settings,
        session: ClientSession,
        oauth: SpotifyOAuth,
        db_engine: AsyncEngine,
        db_sessionmaker: async_sessionmaker[AsyncSession],
        redis_pool: ConnectionPool,
        queue_service: QueueService,
        turnstile_verifier: TurnstileVerifier,
    ):
        self.settings = settings
        self.session = session
        self.oauth = oauth
        self.db_engine = db_engine
        self.db_sessionmaker = db_sessionmaker
        self.redis_pool = redis_pool
        self.queue_service = queue_service
        self.turnstile_verifier = turnstile_verifier

        # for fetches that outlive the request that started them
        self.background_tasks: set[Task] = set()
        self.track_streams: dict[TrackStreamKey, TrackStream] = {}


def get_state(request: Request) -> State:
    return request.app.state[APP_STATE_KEY]


def get_settings(state: Annotated[State, Depends(get_state)]) -> Settings:
    return state.settings


def get_oauth(state: Annotated[State, Depends(get_state)]) -> SpotifyOAuth:
    return state.oauth


def get_session(state: Annotated[State, Depends(get_state)]) -> ClientSession:
    return state.session
