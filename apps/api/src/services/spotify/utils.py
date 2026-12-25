from datetime import UTC, datetime

from src.services.spotify.models import (
    LIKED_SONGS_ID,
    CurrentUser,
    ExternalUrls,
    Playlist,
    SavedTracksSummary,
    User,
)


def build_liked_songs_playlist(
    user: CurrentUser, saved_tracks: SavedTracksSummary
) -> Playlist:
    return Playlist(
        id=LIKED_SONGS_ID,
        uri=LIKED_SONGS_ID,
        snapshot_id=f"liked-{saved_tracks.total}-{saved_tracks.last_added_at}",
        collaborative=False,
        public=False,
        images=None,
        name="Liked Songs",
        description=None,
        owner=User.model_validate(user.model_dump()),
        tracks=Playlist.Tracks(total=saved_tracks.total),
        external_urls=ExternalUrls(
            spotify="https://open.spotify.com/collection/tracks"
        ),
    )


def get_formatted_date() -> str:
    """Return the current UTC date formatted as 'Month D, YYYY'"""
    return datetime.now(UTC).strftime("%B %-d, %Y")
