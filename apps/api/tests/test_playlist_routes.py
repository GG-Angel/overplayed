from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient

from src.core.exceptions import NotFoundException
from src.server import build_app
from src.services.spotify.dependencies import get_spotify_service
from src.services.spotify.models import Track

PLAYLIST_ID = "37i9dQZF1DXcBWIGoYBM5M"


def build_client(service: MagicMock) -> TestClient:
    app = build_app()
    app.dependency_overrides[get_spotify_service] = lambda: service
    return TestClient(app)


def track(track_id: str) -> dict:
    urls = {"spotify": f"https://open.spotify.com/track/{track_id}"}
    artist = {"id": "a", "uri": "spotify:artist:a", "name": "A", "external_urls": urls}
    return {
        "id": track_id,
        "uri": f"spotify:track:{track_id}",
        "explicit": False,
        "album": {
            "id": "b",
            "uri": "spotify:album:b",
            "album_type": "album",
            "images": [],
            "name": "B",
            "release_date": "2026-01-01",
            "artists": [artist],
            "total_tracks": 1,
            "external_urls": urls,
        },
        "artists": [artist],
        "duration_ms": 1000,
        "name": track_id,
        "is_local": False,
        "external_urls": urls,
        "external_ids": {"isrc": "USRC17607839"},
    }


@pytest.fixture
def service() -> MagicMock:
    service = MagicMock()
    service.get_playlist = AsyncMock(return_value=MagicMock(id=PLAYLIST_ID))

    async def tracks(_: str) -> AsyncIterator[Track]:
        for track_id in ("one", "two"):
            yield Track.model_validate(track(track_id))

    service.get_playlist_tracks = tracks
    return service


def test_stream_playlist_tracks(service: MagicMock) -> None:
    response = build_client(service).get(f"/api/playlists/{PLAYLIST_ID}/tracks")

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/x-ndjson"
    lines = response.text.splitlines()
    assert [line.split('"id":"')[1].split('"')[0] for line in lines] == ["one", "two"]


def test_stream_playlist_tracks_returns_404_for_unknown_playlist(
    service: MagicMock,
) -> None:
    service.get_playlist = AsyncMock(side_effect=NotFoundException())

    response = build_client(service).get(f"/api/playlists/{PLAYLIST_ID}/tracks")

    assert response.status_code == 404
    assert response.json() == {"detail": "Resource not found"}
