from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl, NonNegativeInt

from src.services.spotify.models import TrackUriRegex


class SwipesFormOptions(BaseModel):
    backup_enabled: bool
    remove_from_likes: bool


class SwipedTrackForm(BaseModel):
    uri: str = Field(pattern=TrackUriRegex)
    name: str
    artist: str
    cover_url: HttpUrl | None
    duration_ms: NonNegativeInt
    release_year: int | None
    was_cut: bool


class SwipesForm(BaseModel):
    submission_id: UUID
    options: SwipesFormOptions
    swipes: list[SwipedTrackForm] = Field(min_length=1)
