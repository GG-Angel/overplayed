from collections.abc import AsyncIterator, Iterable, Sequence
from contextlib import asynccontextmanager
from typing import Any
from unittest.mock import Mock

from aiohttp import web
from aiohttp.test_utils import TestServer
from spotipy import Spotify

from src.database.schemas import SwipedTrack
from src.services.spotify.client import SpotifyClient

PLAYLIST_ID = "p" * 22
USER: dict[str, Any] = {
    "id": "user",
    "uri": "spotify:user:user",
    "display_name": "User",
    "external_urls": {"spotify": "https://open.spotify.com/user/user"},
    "email": "user@x.com",
    "images": [],
}


@asynccontextmanager
async def run_server(routes: Iterable[web.AbstractRouteDef]) -> AsyncIterator[str]:
    """Serve routes on a local port and give the URL they are served from."""
    app = web.Application()
    app.add_routes(routes)
    async with TestServer(app) as server:
        yield str(server.make_url("")).rstrip("/")


def build_preview_url(expires_at: int) -> str:
    return f"https://cdn.x.com/preview.mp3?hdnea=exp={expires_at}~acl=/*~hmac=abc"


def build_playlist(playlist_id: str = PLAYLIST_ID, **overrides: Any) -> dict[str, Any]:
    return {
        "id": playlist_id,
        "uri": f"spotify:playlist:{playlist_id}",
        "collaborative": False,
        "description": None,
        "images": None,
        "name": "Playlist",
        "owner": USER,
        "snapshot_id": "snapshot",
        "items": {"total": 3},
        "external_urls": {"spotify": "https://open.spotify.com/playlist/p"},
        **overrides,
    }


def build_track_uri(number: int) -> str:
    return f"spotify:track:{number:022}"


def build_swiped_track(**overrides: Any) -> SwipedTrack:
    return SwipedTrack(
        **{
            "uri": build_track_uri(1),
            "name": "Track",
            "artist": "Artist",
            "cover_url": None,
            "duration_ms": 1000,
            "release_year": None,
            "was_cut": True,
            **overrides,
        }
    )


def build_track(number: int) -> dict[str, Any]:
    artist = {
        "id": "artist",
        "uri": "spotify:artist:artist",
        "name": "Artist",
        "external_urls": {"spotify": "https://open.spotify.com/artist/artist"},
    }
    return {
        "id": f"{number:022}",
        "type": "track",
        "uri": build_track_uri(number),
        "explicit": False,
        "album": {
            "id": "album",
            "uri": "spotify:album:album",
            "album_type": "album",
            "images": [],
            "name": "Album",
            "release_date": "2026-01-01",
            "artists": [artist],
            "total_tracks": 1,
            "external_urls": {"spotify": "https://open.spotify.com/album/album"},
        },
        "artists": [artist],
        "duration_ms": 1000,
        "name": f"Track {number}",
        "is_local": False,
        "external_urls": {"spotify": "https://open.spotify.com/track/track"},
        "external_ids": {"isrc": "USABC1234567"},
    }


def build_track_items(*numbers: int) -> list[dict[str, Any]]:
    return [{"is_local": False, "item": build_track(number)} for number in numbers]


def build_saved_track_items(*numbers: int) -> list[dict[str, Any]]:
    return [{"track": build_track(number)} for number in numbers]


def serve_pages(items: Sequence[dict[str, Any] | None]):
    """Build a fake Spotify endpoint that returns the items page by page."""

    def get_page(*, offset: int = 0, limit: int, **_: Any) -> dict[str, Any]:
        return {"items": items[offset : offset + limit], "total": len(items)}

    return get_page


def build_spotify() -> Mock:
    """Build a fake Spotify whose user has one playlist, with tracks 1, 2 and 3."""
    spotify = Mock(spec=Spotify)
    spotify.me.return_value = USER
    spotify.current_user_playlists.side_effect = serve_pages([build_playlist()])
    spotify.current_user_saved_tracks.side_effect = serve_pages([])
    spotify.playlist_items.side_effect = serve_pages(build_track_items(1, 2, 3))
    return spotify


def build_client(
    spotify: Mock, *, page_size: int = 2, max_offset: int = 10000
) -> SpotifyClient:
    return SpotifyClient(
        spotify,
        "user",
        playlist_limit=page_size,
        playlist_tracks_limit=page_size,
        get_saved_tracks_limit=page_size,
        edit_saved_tracks_limit=page_size,
        max_pagination_offset=max_offset,
    )
