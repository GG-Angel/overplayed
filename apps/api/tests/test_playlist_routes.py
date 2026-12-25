from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded

from src.core.problems import PlaylistNotFoundError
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
    service.get_playlist = AsyncMock(side_effect=PlaylistNotFoundError())

    response = build_client(service).get(f"/api/playlists/{PLAYLIST_ID}/tracks")

    assert response.status_code == 404
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json() == {
        "type": "playlist-not-found",
        "title": "Playlist not found or not owned by the user.",
        "status": 404,
    }


def test_rate_limit_is_a_problem(service: MagicMock) -> None:
    limit = MagicMock(error_message=None)
    limit.limit = "30 per 1 minute"
    service.get_playlist = AsyncMock(side_effect=RateLimitExceeded(limit))

    response = build_client(service).get(f"/api/playlists/{PLAYLIST_ID}")

    assert response.status_code == 429
    assert response.json() == {
        "type": "rate-limited",
        "title": "Rate limit exceeded.",
        "status": 429,
        "detail": "30 per 1 minute",
    }


def test_validation_error_is_a_problem(service: MagicMock) -> None:
    response = build_client(service).get("/api/playlists/not-a-playlist")

    assert response.status_code == 422
    assert response.headers["content-type"] == "application/problem+json"
    body = response.json()
    assert body["type"] == "request-validation-failed"
    assert body["status"] == 422
    assert body["errors"][0]["loc"] == ["path", "playlist_id"]


def test_unhandled_error_hides_detail(service: MagicMock) -> None:
    service.get_playlist = AsyncMock(side_effect=RuntimeError("secret"))
    app = build_app()
    app.dependency_overrides[get_spotify_service] = lambda: service

    response = TestClient(app, raise_server_exceptions=False).get(
        f"/api/playlists/{PLAYLIST_ID}"
    )

    assert response.status_code == 500
    assert response.json() == {
        "type": "unhandled-exception",
        "title": "Unhandled exception occurred.",
        "status": 500,
    }
