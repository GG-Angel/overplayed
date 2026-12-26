from unittest.mock import call

import pytest

from src.services.spotify.models import SavedTracksSummary
from tests.helpers import (
    PLAYLIST_ID,
    build_client,
    build_playlist,
    build_saved_track_items,
    build_spotify,
    build_track,
    build_track_items,
    build_track_uri,
    serve_pages,
)

URIS = [build_track_uri(number) for number in range(5)]


@pytest.fixture
def spotify():
    return build_spotify()


async def read_playlist(client):
    return [track.name async for track in client.get_playlist_tracks(PLAYLIST_ID)]


@pytest.mark.parametrize(
    ("num_playlists", "num_pages_fetched"), [(0, 1), (1, 1), (2, 2), (3, 2)]
)
async def test_playlists_are_fetched_until_a_page_is_not_full(
    spotify, num_playlists, num_pages_fetched
):
    playlist_ids = [f"playlist-{number}" for number in range(num_playlists)]
    spotify.current_user_playlists.side_effect = serve_pages(
        [build_playlist(playlist_id) for playlist_id in playlist_ids]
    )

    playlists = await build_client(spotify, page_size=2).get_editable_playlists()

    assert [playlist.id for playlist in playlists] == playlist_ids
    assert spotify.current_user_playlists.call_count == num_pages_fetched


async def test_unavailable_playlists_are_skipped(spotify):
    spotify_playlist = build_playlist("editorial", owner={"id": "spotify"})
    del spotify_playlist["items"]
    spotify.current_user_playlists.side_effect = serve_pages(
        [None, spotify_playlist, build_playlist("owned")]
    )

    playlists = await build_client(spotify).get_editable_playlists()

    assert [playlist.id for playlist in playlists] == ["owned"]


async def test_tracks_without_an_isrc_are_returned(spotify):
    [item] = build_track_items(1)
    item["item"]["external_ids"] = {}
    spotify.playlist_items.side_effect = serve_pages([item])

    assert await read_playlist(build_client(spotify)) == ["Track 1"]


async def test_fetching_stops_at_the_maximum_offset(spotify):
    spotify.playlist_items.side_effect = serve_pages(build_track_items(*range(1, 9)))

    client = build_client(spotify, page_size=2, max_offset=4)

    assert await read_playlist(client) == ["Track 1", "Track 2", "Track 3", "Track 4"]


async def test_repeated_playlist_tracks_are_returned_once(spotify):
    spotify.playlist_items.side_effect = serve_pages(build_track_items(1, 2, 1, 3, 2))

    assert await read_playlist(build_client(spotify)) == [
        "Track 1",
        "Track 2",
        "Track 3",
    ]


LOCAL_FILE = {"is_local": True, "item": build_track(9) | {"id": None}}
REMOVED_TRACK = {"is_local": False, "item": None}
PODCAST_EPISODE = {"is_local": False, "item": {"type": "episode", "id": "episode"}}


@pytest.mark.parametrize(
    "item",
    [LOCAL_FILE, REMOVED_TRACK, PODCAST_EPISODE],
    ids=["local file", "removed track", "podcast episode"],
)
async def test_items_that_are_not_spotify_tracks_are_skipped(spotify, item):
    [first_track, second_track] = build_track_items(1, 2)
    spotify.playlist_items.side_effect = serve_pages([first_track, item, second_track])

    assert await read_playlist(build_client(spotify)) == ["Track 1", "Track 2"]


async def test_saved_tracks_come_from_every_page(spotify):
    spotify.current_user_saved_tracks.side_effect = serve_pages(
        build_saved_track_items(1, 2, 3)
    )

    tracks = [track.name async for track in build_client(spotify).get_saved_tracks()]

    assert tracks == ["Track 1", "Track 2", "Track 3"]


async def test_saved_tracks_summary_describes_the_newest_like(spotify):
    spotify.current_user_saved_tracks.side_effect = serve_pages(
        [{"added_at": "2026-01-02"}, {"added_at": "2026-01-01"}]
    )

    summary = await build_client(spotify).get_saved_tracks_summary()

    assert summary == SavedTracksSummary(total=2, last_added_at="2026-01-02")


async def test_playlist_tracks_are_added_in_batches(spotify):
    await build_client(spotify, page_size=2).add_playlist_tracks(PLAYLIST_ID, URIS)

    assert spotify.playlist_add_items.call_args_list == [
        call(PLAYLIST_ID, URIS[0:2]),
        call(PLAYLIST_ID, URIS[2:4]),
        call(PLAYLIST_ID, URIS[4:5]),
    ]


async def test_playlist_tracks_are_removed_in_batches(spotify):
    await build_client(spotify, page_size=2).remove_playlist_tracks(PLAYLIST_ID, URIS)

    assert spotify.playlist_remove_all_occurrences_of_items.call_args_list == [
        call(playlist_id=PLAYLIST_ID, items=URIS[0:2]),
        call(playlist_id=PLAYLIST_ID, items=URIS[2:4]),
        call(playlist_id=PLAYLIST_ID, items=URIS[4:5]),
    ]


async def test_saved_tracks_are_removed_in_batches(spotify):
    await build_client(spotify, page_size=2).remove_saved_tracks(URIS)

    assert spotify.current_user_saved_tracks_delete.call_args_list == [
        call(tracks=URIS[0:2]),
        call(tracks=URIS[2:4]),
        call(tracks=URIS[4:5]),
    ]


async def test_created_playlists_are_private(spotify):
    spotify.current_user_playlist_create.return_value = build_playlist("new")

    playlist = await build_client(spotify).create_playlist("Name", "Description")

    assert playlist.id == "new"
    spotify.current_user_playlist_create.assert_called_once_with(
        name="Name", description="Description", public=False
    )
