import Image from "@/components/ui/Image";
import { extractPlaylistCoverUrl, formatTrackCount, type PlaylistDisplayProps } from "./cover";

const PlaylistCover = ({ playlist, onClick }: PlaylistDisplayProps) => {
  const coverUrl = extractPlaylistCoverUrl(playlist);

  return (
    <button
      type="button"
      onClick={() => onClick?.(playlist.id)}
      disabled={playlist.tracks.total <= 0}
      className="group *:border-card-border relative aspect-square w-full cursor-pointer snap-start overflow-hidden rounded-xl *:rounded-xl *:border-2 disabled:pointer-events-none disabled:opacity-50"
    >
      <Image
        src={coverUrl}
        className="aspect-square size-full object-cover"
        alt={`${playlist.name} cover`}
      />
      <div className="from-background/95 to-background/85 absolute inset-0 flex flex-col justify-center overflow-hidden bg-linear-to-t px-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <h3 className="truncate">{playlist.name}</h3>
        <p className="text-muted truncate text-sm">{formatTrackCount(playlist)}</p>
      </div>
    </button>
  );
};

export default PlaylistCover;
