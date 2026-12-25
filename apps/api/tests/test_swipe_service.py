from unittest.mock import AsyncMock, call
from uuid import uuid4

import pytest
from fastapi import BackgroundTasks

from src.core.problems import InvalidSwipesError
from src.database.service import DatabaseService
from src.services.spotify.models import LIKED_SONGS_ID, CurrentUser, Playlist
from src.services.spotify.service import SpotifyService
from src.services.swipe.models import SwipesForm, SwipesFormOptions
from src.services.swipe.service import SwipeService

PLAYLIST_ID = "p" * 22
USER = CurrentUser.model_validate(
    {
        "id": "user",
        "uri": "spotify:user:user",
        "display_name": "User",
        "external_urls": {"spotify": "https://open.spotify.com/user/user"},
        "email": "user@x.com",
        "images": [],
    }
)


@pytest.fixture
def spotify():
    spotify = AsyncMock(spec=SpotifyService)
    spotify.user_id = USER.id
    spotify.get_current_user.return_value = USER
    return spotify


@pytest.fixture
def db():
    return AsyncMock(spec=DatabaseService)


async def test_retry_removes_tracks_after_the_playlist_shrank(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=100)
    form = _build_form(num_cut=150, tracks_swiped=200)

    await _submit(spotify, db, form)

    spotify.remove_playlist_tracks.assert_awaited_once_with(PLAYLIST_ID, form.uris)


async def test_records_swipes_that_fit_the_playlist(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=200)
    form = _build_form(num_cut=150, tracks_swiped=200)

    await _submit(spotify, db, form)

    session = db.record_swipe_session.await_args.args[0]
    assert (session.tracks_swiped, session.tracks_cut) == (200, 150)
    assert session.submission_id == form.submission_id


async def test_does_not_record_more_swipes_than_the_playlist_has(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=100)

    await _submit(spotify, db, _build_form(num_cut=1, tracks_swiped=101))

    db.record_swipe_session.assert_not_awaited()


async def test_rejects_more_cuts_than_swipes(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=100)
    form = _build_form(num_cut=2, tracks_swiped=1)

    with pytest.raises(InvalidSwipesError):
        await _submit(spotify, db, form)

    spotify.remove_playlist_tracks.assert_not_awaited()


async def test_tracks_are_copied_to_a_backup_playlist(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=100)
    backup = _build_playlist(total=0, playlist_id="backup")
    spotify.create_playlist.return_value = backup
    form = _build_form(num_cut=2, tracks_swiped=2, backup_enabled=True)

    assert await _submit(spotify, db, form) == backup

    [name, _description] = spotify.create_playlist.await_args.args
    assert name == "Overplayed / Playlist"
    spotify.add_playlist_tracks.assert_awaited_once_with("backup", form.uris)
    spotify.remove_playlist_tracks.assert_awaited_once_with(PLAYLIST_ID, form.uris)


async def test_tracks_are_kept_when_the_backup_fails(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=100)
    spotify.add_playlist_tracks.side_effect = ConnectionError
    form = _build_form(num_cut=1, tracks_swiped=1, backup_enabled=True)

    with pytest.raises(ConnectionError):
        await _submit(spotify, db, form)

    spotify.remove_playlist_tracks.assert_not_awaited()


async def test_tracks_can_also_be_removed_from_liked_songs(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(total=100)
    form = _build_form(num_cut=1, tracks_swiped=1, remove_from_likes=True)

    await _submit(spotify, db, form)

    assert spotify.remove_playlist_tracks.await_args_list == [
        call(PLAYLIST_ID, form.uris),
        call(LIKED_SONGS_ID, form.uris),
    ]


async def test_swiping_liked_songs_removes_tracks_once(spotify, db):
    spotify.get_playlist.return_value = _build_playlist(
        total=100, playlist_id=LIKED_SONGS_ID
    )
    form = _build_form(num_cut=1, tracks_swiped=1, remove_from_likes=True)

    await _submit(spotify, db, form, playlist_id=LIKED_SONGS_ID)

    spotify.remove_playlist_tracks.assert_awaited_once_with(LIKED_SONGS_ID, form.uris)


async def _submit(
    spotify, db, form: SwipesForm, *, playlist_id: str = PLAYLIST_ID
) -> Playlist | None:
    background_tasks = BackgroundTasks()
    backup = await SwipeService(spotify, db).apply_swipes(
        playlist_id, form, background_tasks
    )
    await background_tasks()
    return backup


def _build_form(
    *,
    num_cut: int,
    tracks_swiped: int,
    backup_enabled: bool = False,
    remove_from_likes: bool = False,
) -> SwipesForm:
    return SwipesForm(
        submission_id=uuid4(),
        options=SwipesFormOptions(
            backup_enabled=backup_enabled, remove_from_likes=remove_from_likes
        ),
        uris=[f"spotify:track:{i:022}" for i in range(num_cut)],
        tracks_swiped=tracks_swiped,
    )


def _build_playlist(*, total: int, playlist_id: str = PLAYLIST_ID) -> Playlist:
    return Playlist.model_validate(
        {
            "id": playlist_id,
            "uri": f"spotify:playlist:{playlist_id}",
            "collaborative": False,
            "description": None,
            "images": None,
            "name": "Playlist",
            "owner": USER.model_dump(),
            "public": False,
            "snapshot_id": "snapshot",
            "tracks": {"total": total},
            "external_urls": {"spotify": "https://open.spotify.com/playlist/p"},
        }
    )
