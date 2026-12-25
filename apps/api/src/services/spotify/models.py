from pydantic import BaseModel, EmailStr, HttpUrl, NonNegativeInt

LIKED_SONGS_ID = "liked-songs"
SpotifyIdPattern = r"[0-9A-Za-z]{22}"
SpotifyIdRegex = rf"^{SpotifyIdPattern}$"
TrackUriRegex = rf"^spotify:track:{SpotifyIdPattern}$"
PlaylistIdRegex = rf"^({LIKED_SONGS_ID}|{SpotifyIdPattern})$"


class TokenInfo(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str
    expires_in: int
    expires_at: int
    scope: str


class SessionInfo(TokenInfo):
    user_id: str
    email: EmailStr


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
    public: bool
    snapshot_id: str
    tracks: Tracks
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
        isrc: str

    explicit: bool
    album: Album
    artists: list[Artist]
    duration_ms: NonNegativeInt
    name: str
    is_local: bool
    external_urls: ExternalUrls
    external_ids: ExternalIds
