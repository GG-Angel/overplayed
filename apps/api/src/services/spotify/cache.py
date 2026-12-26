from hashlib import sha256
from uuid import UUID

from pydantic import TypeAdapter

from src.cache.client import RedisClient
from src.services.spotify.models import CurrentUser, Playlist, Track

_TRACKS = TypeAdapter(list[Track])


class SpotifyCache:
    def __init__(
        self,
        redis: RedisClient,
        *,
        ttl_identities: int,
        ttl_users: int,
        ttl_playlists: int,
        ttl_playlist_tracks: int,
        ttl_backup_playlists: int,
    ):
        self._client = redis
        self._ttl_identities = ttl_identities
        self._ttl_users = ttl_users
        self._ttl_playlists = ttl_playlists
        self._ttl_playlist_tracks = ttl_playlist_tracks
        self._ttl_backup_playlists = ttl_backup_playlists

    async def get_user_id(self, access_token: str) -> str | None:
        return await self._client.get(self._build_identity_key(access_token))

    async def set_user_id(self, access_token: str, user_id: str) -> None:
        await self._client.set(
            self._build_identity_key(access_token),
            user_id,
            self._ttl_identities,
        )

    async def get_user(self, user_id: str) -> CurrentUser | None:
        user = await self._client.get(self._build_user_key(user_id))
        return CurrentUser.model_validate_json(user) if user else None

    async def set_user(self, user: CurrentUser) -> None:
        await self._client.set(
            self._build_user_key(user.id),
            user.model_dump_json(),
            self._ttl_users,
        )

    async def get_playlist(self, user_id: str, playlist_id: str) -> Playlist | None:
        playlist = await self._client.hget(
            self._build_playlists_key(user_id), playlist_id
        )
        return Playlist.model_validate_json(playlist) if playlist else None

    async def get_playlists(self, user_id: str) -> list[Playlist] | None:
        playlists = await self._client.hgetall(self._build_playlists_key(user_id))
        if playlists is None:
            return None
        return [Playlist.model_validate_json(p) for p in playlists.values()]

    async def set_playlists(self, user_id: str, playlists: list[Playlist]) -> None:
        await self._client.hsetall(
            self._build_playlists_key(user_id),
            {playlist.id: playlist.model_dump_json() for playlist in playlists},
            self._ttl_playlists,
        )

    async def invalidate_playlists(self, user_id: str) -> None:
        await self._client.delete(self._build_playlists_key(user_id))

    async def get_playlist_tracks(
        self,
        user_id: str,
        playlist_id: str,
        snapshot_id: str,
    ) -> list[Track] | None:
        tracks = await self._client.hget(
            self._build_playlist_tracks_key(user_id),
            self._build_playlist_snapshot_key(playlist_id, snapshot_id),
        )
        return _TRACKS.validate_json(tracks) if tracks else None

    async def set_playlist_tracks(
        self, user_id: str, playlist_id: str, snapshot_id: str, tracks: list[Track]
    ) -> None:
        await self._client.hset(
            self._build_playlist_tracks_key(user_id),
            self._build_playlist_snapshot_key(playlist_id, snapshot_id),
            _TRACKS.dump_json(tracks).decode(),
            self._ttl_playlist_tracks,
        )

    async def get_backup_playlist(
        self, user_id: str, submission_id: UUID
    ) -> Playlist | None:
        backup = await self._client.get(
            self._build_backup_playlist_key(user_id, submission_id)
        )
        return Playlist.model_validate_json(backup) if backup else None

    async def set_backup_playlist(
        self, user_id: str, submission_id: UUID, backup: Playlist
    ) -> None:
        await self._client.set(
            self._build_backup_playlist_key(user_id, submission_id),
            backup.model_dump_json(),
            self._ttl_backup_playlists,
        )

    @staticmethod
    def _build_identity_key(access_token: str) -> str:
        return RedisClient.key("identities", sha256(access_token.encode()).hexdigest())

    @staticmethod
    def _build_user_key(user_id: str) -> str:
        """users:{user_id}"""
        return RedisClient.key("users", user_id)

    @staticmethod
    def _build_playlists_key(user_id: str) -> str:
        """users:{user_id}:playlists"""
        return RedisClient.key(SpotifyCache._build_user_key(user_id), "playlists")

    @staticmethod
    def _build_playlist_tracks_key(user_id: str) -> str:
        """users:{user_id}:playlists:tracks"""
        return RedisClient.key(SpotifyCache._build_playlists_key(user_id), "tracks")

    @staticmethod
    def _build_playlist_snapshot_key(playlist_id: str, snapshot_id: str) -> str:
        """playlistId:snapshotId"""
        return RedisClient.key(playlist_id, snapshot_id)

    @staticmethod
    def _build_backup_playlist_key(user_id: str, submission_id: UUID) -> str:
        """users:{user_id}:backups:{submission_id}"""
        return RedisClient.key(
            SpotifyCache._build_user_key(user_id), "backups", str(submission_id)
        )
