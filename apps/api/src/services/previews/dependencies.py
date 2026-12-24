from typing import Annotated

from aiohttp import ClientSession
from fastapi import Depends

from src.cache.client import RedisClient, get_redis_client
from src.core.config import PreviewsConfig
from src.services.previews.cache import DeezerCache
from src.services.previews.client import DeezerClient
from src.services.previews.service import DeezerService
from src.state import get_previews_config, get_session


def get_deezer_service(
    session: Annotated[ClientSession, Depends(get_session)],
    redis: Annotated[RedisClient, Depends(get_redis_client)],
    config: Annotated[PreviewsConfig, Depends(get_previews_config)],
) -> DeezerService:
    return DeezerService(
        deezer=DeezerClient(session=session),
        cache=DeezerCache(
            redis=redis,
            ttl_previews_hit=config.hit_ttl,
            ttl_previews_miss=config.miss_ttl,
        ),
    )
