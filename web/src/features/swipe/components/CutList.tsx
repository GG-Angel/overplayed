import { AnimatePresence, motion } from "framer-motion";
import { Undo2 } from "lucide-react";
import type { TrackResponse } from "@/api/generated/model";
import TrackDetails from "@/components/playlist/TrackDetails";
import IconButton from "@/components/ui/buttons/IconButton";
import Card from "@/components/ui/cards/Card";
import Image from "@/components/ui/Image";
import { cn, extractImageUrl } from "@/lib/utils";

const MAX_UNFADED_TRACKS = 6;

type CutListProps = {
  tracks: TrackResponse[];
  onKeep: (uri: string) => void;
};

const CutList = ({ tracks, onKeep }: CutListProps) => {
  const isFaded = tracks.length > MAX_UNFADED_TRACKS;

  return (
    <Card padding="none" className="relative lg:max-h-full">
      <ul
        className={cn(
          "w-full max-h-80 md:max-h-115 lg:max-h-none phone-landscape:max-h-60 overflow-y-auto snap-y scroll-pt-2 py-2",
          isFaded && "pb-14 lg:pb-2"
        )}
      >
        <AnimatePresence initial={false}>
          {tracks.map((track) => (
            <motion.li
              key={track.uri}
              className="flex items-center gap-3 px-4 py-2 overflow-hidden snap-start transition-colors hover:bg-faded/40"
              exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <Image
                src={extractImageUrl(track.album.images, "sm")}
                className="size-12 shrink-0 object-cover rounded-sm"
                alt=""
              />
              <TrackDetails track={track} />
              <IconButton
                aria-label={`Undo ${track.name}`}
                title="Undo"
                icon={Undo2}
                size="xs"
                iconSize="sm"
                variant="ghost"
                className="ml-auto -mr-2 shrink-0"
                onClick={() => onKeep(track.uri)}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {isFaded && (
        <div className="absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-card to-transparent pointer-events-none lg:hidden" />
      )}
    </Card>
  );
};

export default CutList;
