import json
from http import HTTPStatus
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest
from slowapi.errors import RateLimitExceeded

from src.core.limiter import handle_rate_limit_exceeded
from src.server import build_app
from src.settings import settings

ERROR_REF = "#/components/schemas/ErrorResponse"

COMMITTED_SPEC = Path(__file__).resolve().parents[3] / "web" / "openapi.json"

AUTHENTICATED_OPERATIONS = {
    "logout",
    "get_current_user",
    "list_playlists",
    "get_playlist",
    "stream_playlist_tracks",
    "submit_swipes",
    "get_user_swipe_stats",
}

REDIRECT_OPERATIONS = {"login", "oauth_callback", "verify_email"}


@pytest.fixture(scope="module")
def spec() -> dict[str, Any]:
    return build_app().openapi()


def operations(spec: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {
        operation["operationId"]: operation
        for path_item in spec["paths"].values()
        for operation in path_item.values()
    }


def error_ref(operation: dict[str, Any], status: str) -> str:
    return operation["responses"][status]["content"]["application/json"]["schema"][
        "$ref"
    ]


def test_metadata(spec: dict[str, Any]) -> None:
    assert spec["openapi"] == "3.1.0"
    assert spec["info"]["title"] == "Overplayed API"
    assert spec["info"]["version"] == "1.0.0"


def test_operation_ids(spec: dict[str, Any]) -> None:
    assert set(operations(spec)) == {
        "login",
        "oauth_callback",
        "logout",
        "get_current_user",
        "get_swipe_leaderboard",
        "list_playlists",
        "get_playlist",
        "stream_playlist_tracks",
        "submit_swipes",
        "get_track_preview",
        "get_global_swipe_stats",
        "get_user_swipe_stats",
        "get_queue_overview",
        "get_access_status",
        "request_access",
        "verify_email",
        "health_check",
    }


def test_json_responses_have_schemas(spec: dict[str, Any]) -> None:
    for operation_id, operation in operations(spec).items():
        for status, response in operation["responses"].items():
            for media_type, content in response.get("content", {}).items():
                assert content.get("schema") or content.get("itemSchema"), (
                    f"{operation_id} {status} {media_type} has no schema"
                )


def test_redirects(spec: dict[str, Any]) -> None:
    for operation_id in REDIRECT_OPERATIONS:
        responses = operations(spec)[operation_id]["responses"]
        assert "307" in responses
        assert "200" not in responses
        assert "content" not in responses["307"]


def test_no_content_responses(spec: dict[str, Any]) -> None:
    for operation_id in ("logout", "request_access"):
        responses = operations(spec)[operation_id]["responses"]
        assert "204" in responses
        assert "200" not in responses
        assert "content" not in responses["204"]


def test_track_stream(spec: dict[str, Any]) -> None:
    response = operations(spec)["stream_playlist_tracks"]["responses"]["200"]
    assert response["content"] == {
        "application/x-ndjson": {
            "schema": {"$ref": "#/components/schemas/TrackResponse"}
        }
    }
    schemas = spec["components"]["schemas"]
    assert "TrackResponse" in schemas
    assert "ExternalIdsResponse" in schemas


def test_session_security(spec: dict[str, Any]) -> None:
    assert spec["components"]["securitySchemes"] == {
        "SessionCookie": {
            "type": "apiKey",
            "in": "cookie",
            "name": "session_id",
            "description": "Session cookie.",
        }
    }
    for operation_id, operation in operations(spec).items():
        if operation_id in AUTHENTICATED_OPERATIONS:
            assert operation["security"] == [{"SessionCookie": []}]
            assert error_ref(operation, "401") == ERROR_REF
            assert not any(
                parameter["in"] == "cookie"
                for parameter in operation.get("parameters", [])
            )
        else:
            assert "security" not in operation
            assert "401" not in operation["responses"]


def test_rate_limited_responses(spec: dict[str, Any]) -> None:
    for operation_id, operation in operations(spec).items():
        if operation_id == "health_check":
            assert "429" not in operation["responses"]
        else:
            assert error_ref(operation, "429") == ERROR_REF


def test_documented_errors(spec: dict[str, Any]) -> None:
    ops = operations(spec)
    assert error_ref(ops["login"], "400") == ERROR_REF
    assert error_ref(ops["get_playlist"], "404") == ERROR_REF
    assert error_ref(ops["stream_playlist_tracks"], "404") == ERROR_REF
    assert error_ref(ops["submit_swipes"], "400") == ERROR_REF
    assert error_ref(ops["submit_swipes"], "404") == ERROR_REF
    assert error_ref(ops["get_access_status"], "404") == ERROR_REF
    assert error_ref(ops["request_access"], "400") == ERROR_REF
    assert error_ref(ops["request_access"], "403") == ERROR_REF


def test_errors_have_reasons(spec: dict[str, Any]) -> None:
    for operation_id, operation in operations(spec).items():
        for status, response in operation["responses"].items():
            if status.startswith("4") and status != "422":
                assert response["description"] != HTTPStatus(int(status)).phrase, (
                    f"{operation_id} {status} has no reason"
                )


def test_access_status_is_discriminated(spec: dict[str, Any]) -> None:
    schema = operations(spec)["get_access_status"]["responses"]["200"]["content"][
        "application/json"
    ]["schema"]
    assert schema["discriminator"] == {
        "propertyName": "status",
        "mapping": {
            "active": "#/components/schemas/ActiveUserStatusResponse",
            "in_queue": "#/components/schemas/QueuedUserStatusResponse",
            "confirmation_pending": "#/components/schemas/ConfirmationPendingResponse",
        },
    }
    for ref in schema["discriminator"]["mapping"].values():
        variant = spec["components"]["schemas"][ref.rsplit("/", 1)[-1]]
        assert "status" in variant["required"]


def test_schema_names_are_specific(spec: dict[str, Any]) -> None:
    schemas = set(spec["components"]["schemas"])
    assert not schemas & {"Tracks", "User", "Metrics", "ExternalIds", "TrackPreview"}
    assert {
        "PlaylistTracksResponse",
        "LeaderboardUserResponse",
        "LeaderboardMetricsResponse",
        "TrackPreviewResponse",
    } <= schemas


def test_docs_are_served_under_api_prefix_in_debug(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "app_debug", True)
    app = build_app()
    assert app.openapi_url == "/api/openapi.json"
    assert app.docs_url == "/api/docs"
    assert app.redoc_url is None


def test_docs_are_hidden_outside_debug(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "app_debug", False)
    app = build_app()
    assert app.openapi_url is None
    assert app.docs_url is None
    assert app.openapi()["paths"]


def test_rate_limit_error_matches_error_response() -> None:
    limit = MagicMock(error_message=None)
    limit.limit = "5 per 1 hour"
    response = handle_rate_limit_exceeded(MagicMock(), RateLimitExceeded(limit))
    assert response.status_code == 429
    assert json.loads(bytes(response.body)) == {
        "detail": "Rate limit exceeded: 5 per 1 hour"
    }


def test_committed_spec_is_current(spec: dict[str, Any]) -> None:
    assert json.loads(COMMITTED_SPEC.read_text()) == spec, (
        "web/openapi.json is stale: run "
        "`uv run --env-file ../../.env python -m src.openapi > ../../web/openapi.json`"
    )
