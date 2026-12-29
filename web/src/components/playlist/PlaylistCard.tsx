import { ArrowUpRight } from "lucide-react";
import {
  extractPlaylistCoverUrl,
  formatTrackCount,
  type PlaylistDisplayProps,
} from "@/components/playlist/cover";
import Image from "@/components/ui/Image";
import Card from "../ui/cards/Card";

const PlaylistCard = ({ playlist, onClick }: PlaylistDisplayProps) => {
  const coverUrl = extractPlaylistCoverUrl(playlist);

  return (
    <Card
      as="button"
      type="button"
      onClick={() => onClick?.(playlist.id)}
      disabled={playlist.tracks.total <= 0}
      className="group relative h-32 w-full snap-start gap-4 px-4 py-3 text-left not-disabled:cursor-pointer disabled:opacity-50"
    >
      {/* Blurred backdrop */}
      <Image
        src={coverUrl}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-cover opacity-15 blur-lg"
      />
      <div className="absolute inset-0 bg-linear-to-t from-black/60 to-black/20 transition-colors group-hover:to-black/40" />

      {/* Cover */}
      <Image
        src={coverUrl}
        alt={playlist.name}
        loading="lazy"
        className="z-10 aspect-square h-full rounded-sm object-cover transition-transform"
      />

      {/* Text + icon */}
      <div className="z-10 flex w-full flex-col justify-between overflow-hidden">
        <ArrowUpRight className="group-hover:text-primary origin-top-right self-end transition group-hover:scale-125" />
        <div>
          <p className="truncate font-semibold">{playlist.name}</p>
          <p className="text-muted truncate text-sm">{formatTrackCount(playlist)}</p>
        </div>
      </div>
    </Card>
  );
};

export default PlaylistCard;
