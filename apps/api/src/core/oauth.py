from urllib.parse import urljoin

from spotipy import SpotifyOAuth
from spotipy.cache_handler import CacheHandler

from src.core.config import AppConfig, SpotifyConfig


class NoOpCacheHandler(CacheHandler):
    def get_cached_token(self) -> None:
        return None

    def save_token_to_cache(self, token_info: dict[str, object]) -> None:
        return None


def build_spotify_oauth(spotify: SpotifyConfig, app: AppConfig) -> SpotifyOAuth:
    return SpotifyOAuth(
        client_id=spotify.client_id,
        client_secret=spotify.client_secret.get_secret_value(),
        redirect_uri=urljoin(str(app.frontend_url), "/api/auth/callback"),
        scope=spotify.scope,
        cache_handler=NoOpCacheHandler(),
    )
