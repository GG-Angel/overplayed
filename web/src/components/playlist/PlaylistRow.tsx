import { ArrowUpRight } from "lucide-react";
import { formatTrackCount, type PlaylistDisplayProps } from "./cover";

const PlaylistRow = ({ playlist, onClick }: PlaylistDisplayProps) => {
  return (
    <button
      type="button"
      onClick={() => onClick?.(playlist.id)}
      disabled={playlist.tracks.total <= 0}
      className="group hover:bg-card flex shrink-0 snap-start items-center justify-between gap-4 rounded-md px-3 py-1.5 text-nowrap transition-colors not-disabled:cursor-pointer disabled:opacity-50"
    >
      <span className="truncate font-semibold">{playlist.name}</span>
      <div className="flex items-center gap-4">
        <span className="text-muted text-sm">{formatTrackCount(playlist)}</span>
        <ArrowUpRight className="text-accent size-5" />
      </div>
    </button>
  );
};

export default PlaylistRow;
