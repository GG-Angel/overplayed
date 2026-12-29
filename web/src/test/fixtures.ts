import type {
  CurrentUserResponse,
  GlobalSwipeMetricsResponse,
  PlaylistResponse,
  TrackResponse,
  UserSwipeMetricsResponse,
} from "../api/generated/model";

export const USER: CurrentUserResponse = {
  id: "listener",
  uri: "spotify:user:listener",
  display_name: "Listener",
  external_urls: { spotify: "https://open.spotify.com/user/listener" },
  email: "listener@example.com",
  images: [],
};

export const TRACK: TrackResponse = {
  id: "track",
  uri: "spotify:track:track",
  explicit: false,
  album: {
    id: "album",
    uri: "spotify:album:album",
    album_type: "single",
    release_date: "2026-01-01",
    artists: [],
    total_tracks: 1,
    name: "Album",
    images: [],
    external_urls: { spotify: "https://open.spotify.com/album/album" },
  },
  artists: [
    {
      id: "artist",
      uri: "spotify:artist:artist",
      name: "Artist",
      external_urls: { spotify: "https://open.spotify.com/artist/artist" },
    },
  ],
  duration_ms: 1000,
  name: "Track",
  is_local: false,
  external_urls: { spotify: "https://open.spotify.com/track/track" },
  external_ids: { isrc: "" },
};

export const PLAYLIST: PlaylistResponse = {
  id: "playlist",
  uri: "spotify:playlist:playlist",
  collaborative: false,
  description: null,
  images: [],
  name: "Playlist",
  owner: USER,
  snapshot_id: "snapshot",
  tracks: { total: 1 },
  external_urls: { spotify: "https://open.spotify.com/playlist/playlist" },
};

export const GLOBAL_STATS: GlobalSwipeMetricsResponse = {
  total_swipes: 1000,
  total_cuts: 250,
  cut_rate: 0.25,
  total_sessions: 20,
  total_users: 5,
};

export const USER_STATS: UserSwipeMetricsResponse = {
  num_swipes: 40,
  num_modified: 1,
  num_cuts: 16,
  num_kept: 24,
  cut_rate: 0.4,
  time_saved_ms: 3_600_000,
  top_cut_artists: [{ name: "Overplayed Artist", num_cuts: 4 }],
  decades: [
    { decade: 2000, num_cuts: 4 },
    { decade: 2010, num_cuts: 12 },
  ],
  recent_cuts: Array.from({ length: 14 }, (_, i) => ({
    id: i + 1,
    uri: `spotify:track:cut${i + 1}`,
    name: `Cut song ${i + 1}`,
    artist: "Overplayed Artist",
    cover_url: null,
  })),
  playlists: [
    {
      playlist_id: PLAYLIST.id,
      num_swipes: 40,
      num_cuts: 16,
      cut_rate: 0.4,
      last_swiped_at: "2026-12-01T12:00:00Z",
    },
  ],
};
