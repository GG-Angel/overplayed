import json
import time
from datetime import UTC, datetime
from unittest.mock import AsyncMock
from urllib.parse import urlsplit
from uuid import uuid4

import pytest
from aiohttp import web
from httpx import ASGITransport, AsyncClient
from redis.asyncio import Redis

from src.core.config import Config
from src.server import build_app, build_lifespan
from src.services import turnstile
from src.services.previews.client import DeezerClient
from src.services.queue.spotify import validator
from src.services.spotify import dependencies
from src.services.spotify.models import LIKED_SONGS_ID
from tests.helpers import (
    PLAYLIST_ID,
    build_playlist,
    build_preview_url,
    build_spotify,
    build_track_uri,
    run_server,
)
from tests.queue.helpers import get_email_jobs

EMAIL = "a@x.com"
ISRC = "USABC1234567"
BACKUP_ID = "b" * 22
UNKNOWN_ID = "x" * 22
COVER_URL = "https://cdn.x.com/cover.jpg"


@pytest.fixture
def spotify(monkeypatch):
    spotify = build_spotify()
    monkeypatch.setattr(dependencies, "Spotify", lambda **_: spotify)
    return spotify


@pytest.fixture
async def external_services(monkeypatch):
    """Spotify's signup page and Cloudflare, which know one user and one token."""

    async def show_signup_page(_request):
        return web.Response(text='"signupServiceAppKey":"key"')

    async def validate_signup(request):
        [email_field] = (await request.json())["fields"]
        if email_field["value"] == EMAIL:
            return web.json_response({"error": {"already_exists": {}}})
        return web.json_response({"success": {}})

    async def verify_turnstile(request):
        form = await request.post()
        return web.json_response({"success": form["response"] == "valid"})

    routes = [
        web.get("/signup", show_signup_page),
        web.post("/validate", validate_signup),
        web.post("/siteverify", verify_turnstile),
    ]
    async with run_server(routes) as server_url:
        monkeypatch.setattr(validator, "_SIGNUP_PAGE_URL", f"{server_url}/signup")
        monkeypatch.setattr(
            validator, "_SIGNUP_VALIDATION_URL", f"{server_url}/validate"
        )
        monkeypatch.setattr(turnstile, "SITEVERIFY_URL", f"{server_url}/siteverify")
        yield


@pytest.fixture
def unreachable_signup_page(external_services, monkeypatch):
    monkeypatch.setattr(validator, "_SIGNUP_PAGE_URL", "http://localhost:1/signup")


@pytest.fixture
async def client(db_sessionmaker, redis_config, external_services, spotify):
    async with Redis.from_url(str(redis_config.url)) as redis:
        await redis.flushdb()

    app = build_app(lifespan=build_lifespan(Config()))
    async with (
        app.router.lifespan_context(app),
        AsyncClient(
            transport=ASGITransport(app),
            base_url="http://api",
            headers={"Authorization": "Bearer token"},
        ) as client,
    ):
        yield client


async def get_json(client, path):
    return (await client.get(path)).json()


async def request_access(client, *, email=EMAIL, turnstile_token="valid"):
    return await client.post(
        "/api/queue/requests",
        json={"email": email, "cf-turnstile-response": turnstile_token},
    )


def build_swipe(number):
    return {
        "uri": build_track_uri(number),
        "name": f"Track {number}",
        "artist": "Artist",
        "cover_url": COVER_URL,
        "duration_ms": 1000,
        "release_year": 2015,
        "was_cut": number == 1,
    }


async def submit_swipes(client, *, submission_id=None):
    """Swipe through three tracks, cutting one and backing it up."""
    return await client.post(
        f"/api/playlists/{PLAYLIST_ID}/swipes",
        json={
            "submission_id": submission_id or str(uuid4()),
            "options": {"backup_enabled": True, "remove_from_likes": False},
            "swipes": [build_swipe(number) for number in (1, 2, 3)],
        },
    )


async def test_health(client):
    assert await get_json(client, "/api/health") == "ok!"


@pytest.mark.usefixtures("unreachable_signup_page")
async def test_app_starts_while_the_signup_page_is_unreachable(client):
    assert await get_json(client, "/api/health") == "ok!"


async def test_playlists_include_liked_songs(client):
    playlists = await get_json(client, "/api/playlists")

    assert [playlist["id"] for playlist in playlists] == [PLAYLIST_ID, LIKED_SONGS_ID]


async def test_playlist_does_not_reveal_the_email_of_its_owner(client):
    playlist = await get_json(client, f"/api/playlists/{PLAYLIST_ID}")

    assert playlist["id"] == PLAYLIST_ID
    assert "email" not in playlist["owner"]


@pytest.mark.parametrize("path", ["", "/tracks"])
@pytest.mark.parametrize(
    ("playlist_id", "expected_status"), [(UNKNOWN_ID, 404), ("invalid", 422)]
)
async def test_unavailable_playlists_are_rejected(
    client, path, playlist_id, expected_status
):
    response = await client.get(f"/api/playlists/{playlist_id}{path}")
    assert response.status_code == expected_status


async def test_tracks_are_sent_one_per_line(client):
    response = await client.get(f"/api/playlists/{PLAYLIST_ID}/tracks")
    tracks = [json.loads(line) for line in response.text.splitlines()]

    assert response.headers["content-type"].startswith("application/x-ndjson")
    assert [track["name"] for track in tracks] == ["Track 1", "Track 2", "Track 3"]


async def test_submitted_swipes_are_removed_and_backed_up(client, spotify):
    spotify.current_user_playlist_create.return_value = build_playlist(BACKUP_ID)

    response = await submit_swipes(client)

    assert response.json()["backup_playlist"]["id"] == BACKUP_ID
    create_backup = spotify.current_user_playlist_create
    assert create_backup.call_args.kwargs["name"] == "Overplayed / Playlist"
    spotify.playlist_add_items.assert_called_once_with(BACKUP_ID, [build_track_uri(1)])
    spotify.playlist_remove_all_occurrences_of_items.assert_called_once_with(
        playlist_id=PLAYLIST_ID, items=[build_track_uri(1)]
    )


async def test_retry_reuses_the_backup_when_removing_tracks_failed(client, spotify):
    spotify.current_user_playlist_create.return_value = build_playlist(BACKUP_ID)
    spotify.playlist_remove_all_occurrences_of_items.side_effect = [
        ConnectionError,
        None,
    ]
    submission_id = str(uuid4())

    with pytest.raises(ConnectionError):
        await submit_swipes(client, submission_id=submission_id)
    response = await submit_swipes(client, submission_id=submission_id)

    assert response.json()["backup_playlist"]["id"] == BACKUP_ID
    spotify.current_user_playlist_create.assert_called_once()
    spotify.playlist_add_items.assert_called_once()


async def test_retry_backs_up_tracks_again_when_the_backup_failed(client, spotify):
    spotify.current_user_playlist_create.side_effect = [
        build_playlist("incomplete"),
        build_playlist(BACKUP_ID),
    ]
    spotify.playlist_add_items.side_effect = [ConnectionError, None]
    submission_id = str(uuid4())

    with pytest.raises(ConnectionError):
        await submit_swipes(client, submission_id=submission_id)
    response = await submit_swipes(client, submission_id=submission_id)

    assert response.json()["backup_playlist"]["id"] == BACKUP_ID
    spotify.playlist_add_items.assert_called_with(BACKUP_ID, [build_track_uri(1)])


async def test_each_submission_gets_its_own_backup(client, spotify):
    spotify.current_user_playlist_create.side_effect = [
        build_playlist("first"),
        build_playlist("second"),
    ]

    first = await submit_swipes(client)
    second = await submit_swipes(client)

    assert first.json()["backup_playlist"]["id"] == "first"
    assert second.json()["backup_playlist"]["id"] == "second"


async def test_submitted_swipes_appear_in_the_stats(client, spotify):
    spotify.current_user_playlist_create.return_value = build_playlist(BACKUP_ID)

    await submit_swipes(client)

    stats = await get_json(client, "/api/stats/me")
    last_swiped_at = stats["playlists"][0].pop("last_swiped_at")
    assert datetime.fromisoformat(last_swiped_at) <= datetime.now(UTC)
    assert isinstance(stats["recent_cuts"][0].pop("id"), int)
    assert stats == {
        "num_swipes": 3,
        "num_cuts": 1,
        "num_kept": 2,
        "num_modified": 1,
        "cut_rate": 0.33,
        "time_saved_ms": 1000,
        "top_cut_artists": [{"name": "Artist", "num_cuts": 1}],
        "decades": [{"decade": 2010, "num_swipes": 3, "num_cuts": 1, "cut_rate": 0.33}],
        "recent_cuts": [
            {
                "uri": build_track_uri(1),
                "name": "Track 1",
                "artist": "Artist",
                "cover_url": COVER_URL,
            }
        ],
        "playlists": [
            {
                "playlist_id": PLAYLIST_ID,
                "num_swipes": 3,
                "num_cuts": 1,
                "cut_rate": 0.33,
            }
        ],
    }
    assert await get_json(client, "/api/stats") == {
        "total_swipes": 3,
        "total_cuts": 1,
        "total_sessions": 1,
        "total_users": 1,
        "cut_rate": 0.33,
    }
    assert await get_json(client, "/api/users/leaderboard") == [
        {
            "user": {"id": "user", "display_name": "User", "picture_url": None},
            "metrics": {"total_swipes": 3, "total_cuts": 1, "cut_rate": 0.33},
        }
    ]


@pytest.mark.parametrize("path", ["/api/stats", "/api/stats/me"])
async def test_cut_rate_is_zero_without_swipes(client, path):
    stats = await get_json(client, path)
    assert stats["cut_rate"] == 0


async def test_preview_response(client, monkeypatch):
    expires_at = int(time.time()) + 600
    url = build_preview_url(expires_at)
    monkeypatch.setattr(
        DeezerClient, "get_track_preview_url", AsyncMock(return_value=url)
    )

    preview = await get_json(client, f"/api/previews/{ISRC}")

    assert preview["isrc"] == ISRC
    assert preview["url"] == url
    assert preview["expires_at"] == expires_at


async def test_user_joins_the_queue_by_confirming_their_email(client, db_sessionmaker):
    response = await request_access(client)
    assert response.status_code == 204

    access = await get_json(client, f"/api/queue/users/{EMAIL}")
    assert access["status"] == "confirmation_pending"

    [email] = await get_email_jobs(db_sessionmaker)
    verification_path = urlsplit(email.variables["verification_url"]).path
    response = await client.get(verification_path)
    assert response.headers["location"].endswith("/access?email=a%40x.com")

    access = await get_json(client, f"/api/queue/users/{EMAIL}")
    assert access["status"] == "in_queue"
    assert access["position_in_queue"] == 1


async def test_queue_overview_of_an_empty_queue(client):
    assert await get_json(client, "/api/queue/overview") == {
        "total_slots": 5,
        "filled_slots": 0,
        "open_slots": 5,
        "num_waiting": 0,
        "next_available_time": None,
    }


@pytest.mark.parametrize(
    ("form", "expected_status"),
    [
        ({"turnstile_token": "invalid"}, 403),
        ({"email": "nobody@x.com"}, 400),
        ({"email": "not-an-email"}, 422),
    ],
    ids=["invalid turnstile token", "unknown Spotify user", "malformed email"],
)
async def test_rejected_access_requests_are_not_saved(
    client, db_sessionmaker, form, expected_status
):
    response = await request_access(client, **form)

    assert response.status_code == expected_status
    assert await get_email_jobs(db_sessionmaker) == []


async def test_unknown_verification_link_redirects_with_an_error(client):
    response = await client.get("/api/queue/verifications/unknown")
    assert response.headers["location"].endswith("/access?error=invalid_token")
