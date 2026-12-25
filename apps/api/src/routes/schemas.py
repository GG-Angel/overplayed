from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    HttpUrl,
    NonNegativeInt,
    PositiveInt,
)

from src.database.service import (
    GlobalSwipeAggregates,
    LeaderboardEntry,
    UserSwipeAggregates,
)

Rate = Annotated[float, Field(ge=0, le=1)]


class _Schema(BaseModel):
    """Base for public HTTP response schemas."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_serialization_defaults_required=True,
    )


class ExternalUrlsResponse(_Schema):
    spotify: HttpUrl


class ImageResponse(_Schema):
    width: NonNegativeInt | None
    height: NonNegativeInt | None
    url: HttpUrl


class UserResponse(_Schema):
    id: str
    uri: str
    display_name: str | None
    external_urls: ExternalUrlsResponse


class CurrentUserResponse(UserResponse):
    email: EmailStr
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
    total_tracks: NonNegativeInt
    external_urls: ExternalUrlsResponse


class ExternalIdsResponse(_Schema):
    isrc: str


class TrackResponse(_Schema):
    id: str
    uri: str
    explicit: bool
    album: AlbumResponse
    artists: list[ArtistResponse]
    duration_ms: NonNegativeInt
    name: str
    is_local: bool
    external_urls: ExternalUrlsResponse
    external_ids: ExternalIdsResponse


class PlaylistTracksResponse(_Schema):
    total: NonNegativeInt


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
    total_swipes: NonNegativeInt
    total_cuts: NonNegativeInt
    cut_rate: Rate
    total_sessions: NonNegativeInt
    total_users: NonNegativeInt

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
    num_swipes: NonNegativeInt
    num_modified: NonNegativeInt
    num_cuts: NonNegativeInt
    num_kept: NonNegativeInt
    cut_rate: Rate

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
    picture_url: HttpUrl | None


class LeaderboardMetricsResponse(_Schema):
    total_swipes: NonNegativeInt
    total_cuts: NonNegativeInt
    cut_rate: Rate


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
    total_slots: PositiveInt
    filled_slots: NonNegativeInt
    open_slots: NonNegativeInt
    num_waiting: NonNegativeInt
    next_available_time: datetime | None


class ActiveUserStatusResponse(_Schema):
    status: Literal["active"] = "active"
    email: EmailStr
    estimated_end_time: datetime


class QueuedUserStatusResponse(_Schema):
    status: Literal["in_queue"] = "in_queue"
    email: EmailStr
    position_in_queue: PositiveInt
    estimated_start_time: datetime | None


class ConfirmationPendingResponse(_Schema):
    status: Literal["confirmation_pending"] = "confirmation_pending"
    email: EmailStr


class ConfirmationFailedResponse(_Schema):
    status: Literal["confirmation_failed"] = "confirmation_failed"
    email: EmailStr


class AccessEndedResponse(_Schema):
    status: Literal["access_ended"] = "access_ended"
    email: EmailStr


AccessStatusResponse = Annotated[
    ConfirmationPendingResponse
    | ConfirmationFailedResponse
    | QueuedUserStatusResponse
    | ActiveUserStatusResponse
    | AccessEndedResponse,
    Field(discriminator="status"),
]


class TrackPreviewResponse(_Schema):
    isrc: str
    url: HttpUrl | None
    expires_at: int | None
    expires_in: int | None
