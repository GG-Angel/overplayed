from fastapi import BackgroundTasks

from src.core.problems import InvalidSwipesError
from src.database.schemas import SwipedTrack, SwipeSession, User
from src.database.service import DatabaseService
from src.services.spotify.models import LIKED_SONGS_ID, Playlist
from src.services.spotify.service import SpotifyService
from src.services.swipe.models import SwipesForm


class SwipeService:
    def __init__(self, spotify: SpotifyService, db: DatabaseService):
        self.spotify = spotify
        self.db = db

    async def apply_swipes(
        self,
        playlist_id: str,
        form: SwipesForm,
        background_tasks: BackgroundTasks,
    ) -> Playlist | None:
        cut_uris = [swipe.uri for swipe in form.swipes if swipe.was_cut]
        if not cut_uris:
            raise InvalidSwipesError()

        source = await self.spotify.get_playlist(playlist_id)
        backup = None
        if form.options.backup_enabled:
            backup = await self.spotify.back_up_tracks(
                source, cut_uris, form.submission_id
            )

        await self.spotify.remove_playlist_tracks(source.id, cut_uris)
        if form.options.remove_from_likes and playlist_id != LIKED_SONGS_ID:
            await self.spotify.remove_playlist_tracks(LIKED_SONGS_ID, cut_uris)

        if len(form.swipes) <= source.tracks.total:
            background_tasks.add_task(self._record_swipes, source, form)
        return backup

    async def _record_swipes(self, source: Playlist, form: SwipesForm) -> None:
        user = await self.spotify.get_current_user()
        await self.db.upsert_user(
            User(
                id=user.id,
                display_name=user.display_name,
                spotify_url=str(user.external_urls.spotify),
                picture_url=str(user.images[-1].url) if user.images else None,
            )
        )
        await self.db.record_swipe_session(
            SwipeSession(
                submission_id=form.submission_id,
                user_id=self.spotify.user_id,
                playlist_id=source.id,
                snapshot_id=source.snapshot_id,
                total_tracks=source.tracks.total,
                tracks_swiped=len(form.swipes),
                tracks_cut=sum(swipe.was_cut for swipe in form.swipes),
                swiped_tracks=[
                    SwipedTrack(**swipe.model_dump(mode="json"))
                    for swipe in form.swipes
                ],
            )
        )
