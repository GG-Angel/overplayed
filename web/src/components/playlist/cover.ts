import type { PlaylistResponse } from "@/api/generated/model";
import { LIKED_SONGS_COVER_URL, LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { extractImageUrl, pluralize } from "@/lib/utils";

export interface PlaylistDisplayProps {
  playlist: PlaylistResponse;
  onClick?: (playlistId: string) => void;
}

export const extractPlaylistCoverUrl = (playlist: PlaylistResponse) => {
  return playlist.id === LIKED_SONGS_PLAYLIST_ID
    ? LIKED_SONGS_COVER_URL
    : extractImageUrl(playlist.images ?? [], "lg");
};

export const formatTrackCount = (playlist: PlaylistResponse) => {
  const { total } = playlist.tracks;
  return `${total} ${pluralize("track", total)}`;
};
