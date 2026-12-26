from pydantic import AliasChoices, BaseModel, EmailStr, Field, HttpUrl, NonNegativeInt

LIKED_SONGS_ID = "liked-songs"
SpotifyIdPattern = r"[0-9A-Za-z]{22}"
SpotifyIdRegex = rf"^{SpotifyIdPattern}$"
TrackUriRegex = rf"^spotify:track:{SpotifyIdPattern}$"
PlaylistIdRegex = rf"^({LIKED_SONGS_ID}|{SpotifyIdPattern})$"


class ExternalUrls(BaseModel):
    spotify: HttpUrl


class Resource(BaseModel):
    id: str
    uri: str


class Image(BaseModel):
    width: NonNegativeInt | None
    height: NonNegativeInt | None
    url: HttpUrl


class User(Resource):
    display_name: str | None
    external_urls: ExternalUrls


class CurrentUser(User):
    email: EmailStr
    images: list[Image]


class Playlist(Resource):
    class Tracks(BaseModel):
        total: NonNegativeInt

    collaborative: bool
    description: str | None
    images: list[Image] | None
    name: str
    owner: User
    snapshot_id: str
    tracks: Tracks = Field(validation_alias=AliasChoices("items", "tracks"))
    """Spotify calls this `items`, while our cache calls it `tracks`."""
    external_urls: ExternalUrls


class Artist(Resource):
    name: str
    external_urls: ExternalUrls


class Album(Resource):
    album_type: str
    images: list[Image]
    name: str
    release_date: str
    artists: list[Artist]
    total_tracks: NonNegativeInt
    external_urls: ExternalUrls


class SavedTracksSummary(BaseModel):
    total: NonNegativeInt
    last_added_at: str | None


class Track(Resource):
    class ExternalIds(BaseModel):
        isrc: str | None = None

    explicit: bool
    album: Album
    artists: list[Artist]
    duration_ms: NonNegativeInt
    name: str
    is_local: bool
    external_urls: ExternalUrls
    external_ids: ExternalIds
