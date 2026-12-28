import { ArrowUpRight } from "lucide-react";
import { formatTrackCount, type PlaylistDisplayProps } from "./cover";

const PlaylistRow = ({ playlist, onClick }: PlaylistDisplayProps) => {
  return (
    <button
      type="button"
      onClick={() => onClick?.(playlist.id)}
      disabled={playlist.tracks.total <= 0}
      className="flex items-center justify-between shrink-0 snap-start group hover:bg-card transition-colors px-3 py-1.5 gap-4 rounded-md text-nowrap not-disabled:cursor-pointer disabled:opacity-50"
    >
      <span className="truncate font-semibold">{playlist.name}</span>
      <div className="flex items-center gap-4">
        <span className="text-sm text-muted">{formatTrackCount(playlist)}</span>
        <ArrowUpRight className="size-5 text-accent" />
      </div>
    </button>
  );
};

export default PlaylistRow;
