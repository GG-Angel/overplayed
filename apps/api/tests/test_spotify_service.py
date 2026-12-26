import asyncio
from threading import Event

import pytest
from redis.asyncio import Redis

from src.cache.client import RedisClient
from src.core.problems import PlaylistNotFoundError
from src.services.spotify.cache import SpotifyCache
from src.services.spotify.models import LIKED_SONGS_ID
from src.services.spotify.service import TRACK_PUBLISH_BATCH, SpotifyService
from tests.helpers import (
    PLAYLIST_ID,
    USER,
    build_client,
    build_playlist,
    build_saved_track_items,
    build_spotify,
    build_track_items,
    build_track_uri,
    serve_pages,
)

OTHER_USER = USER | {"id": "other"}
URIS = [build_track_uri(1)]


class ServiceEnv:
    """A SpotifyService for one user, whose playlist has tracks 1, 2 and 3."""

    def __init__(self, redis_client):
        self.spotify = build_spotify()
        self.cache = SpotifyCache(
            RedisClient(redis_client),
            ttl_identities=60,
            ttl_users=60,
            ttl_playlists=60,
            ttl_playlist_tracks=60,
            ttl_backup_playlists=60,
        )
        self.background_tasks = set()
        self.service = SpotifyService(
            build_client(self.spotify, page_size=TRACK_PUBLISH_BATCH),
            self.cache,
            USER["id"],
            self.background_tasks,
            track_streams={},
        )

    def set_playlists(self, *playlists):
        self.spotify.current_user_playlists.side_effect = serve_pages(list(playlists))

    def set_tracks(self, *numbers):
        self.spotify.playlist_items.side_effect = serve_pages(
            build_track_items(*numbers)
        )

    def hold_back_second_page(self):
        """Make Spotify wait for the returned event before it sends a second page."""
        get_page = self.spotify.playlist_items.side_effect
        is_released = Event()

        def get_page_once_released(*, offset, **kwargs):
            if offset > 0:
                assert is_released.wait(timeout=5)
            return get_page(offset=offset, **kwargs)

        self.spotify.playlist_items.side_effect = get_page_once_released
        return is_released

    async def read_tracks(self, playlist_id=PLAYLIST_ID):
        """Read a playlist's track names, then let the service finish caching."""
        names = await collect_names(self.service.get_playlist_tracks(playlist_id))
        await self.finish_background_tasks()
        return names

    async def finish_background_tasks(self):
        await asyncio.gather(*self.background_tasks)


async def collect_names(tracks):
    return [track.name async for track in tracks]


@pytest.fixture
def env(redis_client):
    return ServiceEnv(redis_client)


async def test_lists_playlists_the_user_can_edit_and_liked_songs(env):
    env.set_playlists(
        build_playlist("owned"),
        build_playlist("followed", owner=OTHER_USER),
        build_playlist("collaborative", owner=OTHER_USER, collaborative=True),
    )

    playlists = await env.service.get_user_playlists()

    playlist_ids = [playlist.id for playlist in playlists]
    assert playlist_ids == ["owned", "collaborative", LIKED_SONGS_ID]


async def test_playlists_are_cached(env):
    fetched_playlists = await env.service.get_user_playlists()

    assert await env.service.get_user_playlists() == fetched_playlists
    assert await env.service.get_playlist(PLAYLIST_ID) == fetched_playlists[0]
    env.spotify.current_user_playlists.assert_called_once()


async def test_playlist_of_another_user_is_not_found(env):
    env.set_playlists(build_playlist(owner=OTHER_USER))

    with pytest.raises(PlaylistNotFoundError):
        await env.service.get_playlist(PLAYLIST_ID)


async def test_tracks_are_cached(env):
    assert await env.read_tracks() == ["Track 1", "Track 2", "Track 3"]
    assert await env.read_tracks() == ["Track 1", "Track 2", "Track 3"]
    env.spotify.playlist_items.assert_called_once()


async def test_empty_playlist_is_cached(env):
    env.set_tracks()

    assert await env.read_tracks() == []
    assert await env.read_tracks() == []
    env.spotify.playlist_items.assert_called_once()


async def test_tracks_are_fetched_again_after_the_playlist_changes(env):
    await env.read_tracks()

    env.set_playlists(build_playlist(snapshot_id="new-snapshot"))
    env.set_tracks(4)
    await env.cache.invalidate_playlists(USER["id"])

    assert await env.read_tracks() == ["Track 4"]


async def test_liked_songs_are_read_from_saved_tracks(env):
    [item] = build_saved_track_items(7)
    env.spotify.current_user_saved_tracks.side_effect = serve_pages(
        [item | {"added_at": "2026-01-01"}]
    )

    assert await env.read_tracks(LIKED_SONGS_ID) == ["Track 7"]


async def test_simultaneous_readers_share_one_fetch(env):
    last_track = TRACK_PUBLISH_BATCH + 1
    env.set_tracks(*range(1, last_track + 1))
    second_page = env.hold_back_second_page()

    reader = env.service.get_playlist_tracks(PLAYLIST_ID)
    other_reader = env.service.get_playlist_tracks(PLAYLIST_ID)
    assert (await anext(reader)).name == "Track 1"
    assert (await anext(other_reader)).name == "Track 1"

    second_page.set()
    expected_names = [f"Track {number}" for number in range(2, last_track + 1)]
    assert await collect_names(reader) == expected_names
    assert await collect_names(other_reader) == expected_names

    num_pages = 2
    assert env.spotify.playlist_items.call_count == num_pages


async def test_tracks_are_cached_even_if_the_reader_leaves_early(env):
    reader = env.service.get_playlist_tracks(PLAYLIST_ID)
    await anext(reader)
    await reader.aclose()
    await env.finish_background_tasks()

    assert await env.read_tracks() == ["Track 1", "Track 2", "Track 3"]
    env.spotify.playlist_items.assert_called_once()


async def test_failed_fetch_reaches_the_reader(env):
    env.spotify.playlist_items.side_effect = ConnectionError("Spotify is down")

    with pytest.raises(ConnectionError, match="Spotify is down"):
        await env.read_tracks()


async def test_tracks_can_be_read_after_a_failed_fetch(env):
    env.spotify.playlist_items.side_effect = ConnectionError("Spotify is down")
    with pytest.raises(ConnectionError):
        await env.read_tracks()
    await env.finish_background_tasks()

    env.set_tracks(1, 2, 3)

    assert await env.read_tracks() == ["Track 1", "Track 2", "Track 3"]


async def test_playlists_can_be_read_and_changed_when_redis_is_unreachable(
    unreachable_redis_config,
):
    async with Redis.from_url(str(unreachable_redis_config.url)) as redis:
        env = ServiceEnv(redis)

        assert await env.read_tracks() == ["Track 1", "Track 2", "Track 3"]
        await env.service.remove_playlist_tracks(PLAYLIST_ID, URIS)

    env.spotify.playlist_remove_all_occurrences_of_items.assert_called_once()


@pytest.mark.parametrize(
    "change_playlists",
    [
        lambda service: service.create_playlist("Name", "Description"),
        lambda service: service.add_playlist_tracks(PLAYLIST_ID, URIS),
        lambda service: service.remove_playlist_tracks(PLAYLIST_ID, URIS),
        lambda service: service.remove_playlist_tracks(LIKED_SONGS_ID, URIS),
    ],
    ids=["create playlist", "add tracks", "remove tracks", "unlike tracks"],
)
async def test_playlists_are_fetched_again_after_a_change(env, change_playlists):
    env.spotify.current_user_playlist_create.return_value = build_playlist("new")
    await env.service.get_user_playlists()

    await change_playlists(env.service)
    await env.service.get_user_playlists()

    assert env.spotify.current_user_playlists.call_count == 2


async def test_removing_tracks_from_liked_songs_unlikes_them(env):
    await env.service.remove_playlist_tracks(LIKED_SONGS_ID, URIS)

    env.spotify.current_user_saved_tracks_delete.assert_called_once_with(tracks=URIS)
    env.spotify.playlist_remove_all_occurrences_of_items.assert_not_called()
