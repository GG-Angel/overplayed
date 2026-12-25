from unittest.mock import AsyncMock, Mock

from spotipy import Spotify

from src.services.spotify.cache import SpotifyCache
from src.services.spotify.client import SpotifyClient
from src.services.spotify.models import LIKED_SONGS_ID
from src.services.spotify.service import SpotifyService

USER = {
    "id": "user",
    "uri": "spotify:user:user",
    "display_name": "User",
    "external_urls": {"spotify": "https://open.spotify.com/user/user"},
    "email": "user@x.com",
    "images": [],
}


async def test_snapshot_changes_when_a_like_replaces_another():
    before = await _get_snapshot_id(total=10, last_added_at="2026-01-01T00:00:00Z")
    after = await _get_snapshot_id(total=10, last_added_at="2026-01-02T00:00:00Z")

    assert before != after


async def test_snapshot_changes_when_a_like_is_removed():
    before = await _get_snapshot_id(total=10, last_added_at="2026-01-01T00:00:00Z")
    after = await _get_snapshot_id(total=9, last_added_at="2026-01-01T00:00:00Z")

    assert before != after


async def test_snapshot_exists_without_likes():
    assert await _get_snapshot_id(total=0, last_added_at=None)


async def _get_snapshot_id(*, total: int, last_added_at: str | None) -> str:
    spotify = Mock(spec=Spotify)
    spotify.me.return_value = USER
    spotify.current_user_playlists.return_value = {"items": []}
    spotify.current_user_saved_tracks.return_value = {
        "total": total,
        "items": [{"added_at": last_added_at}] if last_added_at else [],
    }
    cache = AsyncMock(spec=SpotifyCache)
    cache.get_playlist.return_value = None
    cache.get_playlists.return_value = None
    cache.get_user.return_value = None
    client = SpotifyClient(
        spotify,
        "user",
        playlist_limit=50,
        playlist_tracks_limit=100,
        get_saved_tracks_limit=50,
        edit_saved_tracks_limit=40,
        max_pagination_offset=10000,
    )

    service = SpotifyService(client, cache, "user", set(), {})
    return (await service.get_playlist(LIKED_SONGS_ID)).snapshot_id
