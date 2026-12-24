from cryptography.fernet import Fernet

from src.cache.client import RedisClient
from src.services.spotify.cache import SpotifyCache
from src.services.spotify.models import SessionInfo


async def test_sessions_end_regardless_of_email_case(redis_client):
    cache = SpotifyCache(
        RedisClient(redis_client),
        Fernet.generate_key(),
        ttl_sessions=60,
        ttl_users=60,
        ttl_playlists=60,
        ttl_playlist_tracks=60,
    )
    session_id = await cache.create_session(
        SessionInfo(
            user_id="user",
            email="User@X.com",
            access_token="access",
            refresh_token="refresh",
            token_type="Bearer",
            expires_in=3600,
            expires_at=0,
            scope="",
        )
    )

    await cache.end_all_sessions("user@x.com")

    assert await cache.get_session(session_id) is None
