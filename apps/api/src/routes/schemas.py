from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from src.database.service import (
    GlobalSwipeAggregates,
    LeaderboardEntry,
    UserSwipeAggregates,
)


class _Schema(BaseModel):
    """Base for public HTTP response schemas."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_serialization_defaults_required=True,
    )


class ErrorResponse(_Schema):
    detail: str


class ExternalUrlsResponse(_Schema):
    spotify: str


class ImageResponse(_Schema):
    width: int | None
    height: int | None
    url: str


class UserResponse(_Schema):
    id: str
    uri: str
    display_name: str | None
    external_urls: ExternalUrlsResponse


class CurrentUserResponse(UserResponse):
    email: str
    images: list[ImageResponse]


class ArtistResponse(_Schema):
    id: str
    uri: str
    name: str
    external_urls: ExternalUrlsResponse


class AlbumResponse(_Schema):
    id: str
    uri: str
    album_type: str
    images: list[ImageResponse]
    name: str
    release_date: str
    artists: list[ArtistResponse]
    total_tracks: int
    external_urls: ExternalUrlsResponse


class ExternalIdsResponse(_Schema):
    isrc: str


class TrackResponse(_Schema):
    id: str
    uri: str
    explicit: bool
    album: AlbumResponse
    artists: list[ArtistResponse]
    duration_ms: int
    name: str
    is_local: bool
    external_urls: ExternalUrlsResponse
    external_ids: ExternalIdsResponse


class PlaylistTracksResponse(_Schema):
    total: int


class PlaylistResponse(_Schema):
    id: str
    uri: str
    collaborative: bool
    description: str | None
    images: list[ImageResponse] | None
    name: str
    owner: UserResponse
    public: bool
    snapshot_id: str
    tracks: PlaylistTracksResponse
    external_urls: ExternalUrlsResponse


class SwipesResponse(_Schema):
    backup_playlist: PlaylistResponse | None = None


class GlobalSwipeMetricsResponse(_Schema):
    total_swipes: int
    total_cuts: int
    cut_rate: float
    total_sessions: int
    total_users: int

    @classmethod
    def from_aggregates(
        cls, agg: GlobalSwipeAggregates
    ) -> "GlobalSwipeMetricsResponse":
        return cls(
            total_sessions=agg.total_sessions,
            total_users=agg.total_users,
            total_swipes=agg.total_swipes,
            total_cuts=agg.total_cuts,
            cut_rate=_cut_rate(agg.total_cuts, agg.total_swipes),
        )


class UserSwipeMetricsResponse(_Schema):
    num_swipes: int
    num_modified: int
    num_cuts: int
    num_kept: int
    cut_rate: float

    @classmethod
    def from_aggregates(cls, agg: UserSwipeAggregates) -> "UserSwipeMetricsResponse":
        return cls(
            num_swipes=agg.num_swipes,
            num_cuts=agg.num_cuts,
            num_modified=agg.num_modified,
            num_kept=max(0, agg.num_swipes - agg.num_cuts),
            cut_rate=_cut_rate(agg.num_cuts, agg.num_swipes),
        )


class LeaderboardUserResponse(_Schema):
    id: str
    display_name: str | None
    picture_url: str | None


class LeaderboardMetricsResponse(_Schema):
    total_swipes: int
    total_cuts: int
    cut_rate: float


class LeaderboardResponse(_Schema):
    user: LeaderboardUserResponse
    metrics: LeaderboardMetricsResponse

    @classmethod
    def from_entry(cls, entry: LeaderboardEntry) -> "LeaderboardResponse":
        return cls(
            user=LeaderboardUserResponse.model_validate(entry.user),
            metrics=LeaderboardMetricsResponse(
                total_swipes=entry.total_swipes,
                total_cuts=entry.total_cuts,
                cut_rate=_cut_rate(entry.total_cuts, entry.total_swipes),
            ),
        )


def _cut_rate(cuts: int, swipes: int) -> float:
    return round(cuts / swipes, 2) if swipes > 0 else 0.0


class QueueOverviewResponse(_Schema):
    total_slots: int
    filled_slots: int
    open_slots: int
    num_waiting: int
    next_available_time: datetime | None


class ActiveUserStatusResponse(_Schema):
    status: Literal["active"] = "active"
    email: str
    estimated_end_time: datetime


class QueuedUserStatusResponse(_Schema):
    status: Literal["in_queue"] = "in_queue"
    email: str
    position_in_queue: int
    estimated_start_time: datetime


class ConfirmationPendingResponse(_Schema):
    status: Literal["confirmation_pending"] = "confirmation_pending"
    email: str


AccessStatusResponse = Annotated[
    ConfirmationPendingResponse | ActiveUserStatusResponse | QueuedUserStatusResponse,
    Field(discriminator="status"),
]


class TrackPreviewResponse(_Schema):
    isrc: str
    url: str | None
    expires_at: int | None
    expires_in: int | None
