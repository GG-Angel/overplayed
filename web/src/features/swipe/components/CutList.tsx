import type { TrackResponse } from "@/api/generated/model";
import TrackDetails from "@/components/playlist/TrackDetails";
import Card from "@/components/ui/cards/Card";
import Image from "@/components/ui/Image";
import { cn, extractImageUrl } from "@/lib/utils";

const MAX_UNFADED_TRACKS = 6;

type CutListProps = {
  tracks: TrackResponse[];
};

const CutList = ({ tracks }: CutListProps) => {
  const isFaded = tracks.length > MAX_UNFADED_TRACKS;

  return (
    <Card padding="none" className="relative">
      <ul
        className={cn(
          "w-full max-h-80 md:max-h-115 phone-landscape:max-h-60 overflow-y-auto py-2",
          isFaded && "pb-14"
        )}
      >
        {tracks.map((track) => (
          <li key={track.uri} className="flex items-center gap-3 px-4 py-2">
            <Image
              src={extractImageUrl(track.album.images, "sm")}
              className="size-12 shrink-0 object-cover rounded-sm"
              alt=""
            />
            <TrackDetails track={track} />
          </li>
        ))}
      </ul>
      {isFaded && (
        <div className="absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-card to-transparent pointer-events-none" />
      )}
    </Card>
  );
};

export default CutList;
