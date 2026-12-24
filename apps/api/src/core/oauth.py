from spotipy import SpotifyOAuth
from spotipy.cache_handler import CacheHandler

from src.settings import Settings


class NoOpCacheHandler(CacheHandler):
    def get_cached_token(self) -> None:
        return None

    def save_token_to_cache(self, token_info: dict[str, object]) -> None:
        return None


def build_spotify_oauth(settings: Settings) -> SpotifyOAuth:
    return SpotifyOAuth(
        client_id=settings.spotify_client_id,
        client_secret=settings.spotify_client_secret,
        redirect_uri=f"{settings.app_frontend_url}/api/auth/callback",
        scope=settings.spotify_scope,
        cache_handler=NoOpCacheHandler(),
    )
