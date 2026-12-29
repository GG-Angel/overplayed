import { AnimatePresence, motion } from "framer-motion";
import { Undo2 } from "lucide-react";
import type { TrackResponse } from "@/api/generated/model";
import TrackDetails from "@/components/playlist/TrackDetails";
import IconButton from "@/components/ui/buttons/IconButton";
import Card from "@/components/ui/cards/Card";
import Image from "@/components/ui/Image";
import { cn, extractImageUrl } from "@/lib/utils";

const MAX_UNFADED_TRACKS = 6;

interface CutListProps {
  tracks: TrackResponse[];
  onKeep: (uri: string) => void;
}

const CutList = ({ tracks, onKeep }: CutListProps) => {
  const isFaded = tracks.length > MAX_UNFADED_TRACKS;

  return (
    <Card padding="none" className="relative lg:max-h-full">
      <ul
        className={cn(
          "phone-landscape:max-h-60 max-h-80 w-full snap-y scroll-pt-2 overflow-y-auto py-2 md:max-h-115 lg:max-h-none",
          isFaded && "pb-14 lg:pb-2"
        )}
      >
        <AnimatePresence initial={false}>
          {tracks.map((track) => (
            <motion.li
              key={track.uri}
              className="hover:bg-faded/40 flex snap-start items-center gap-3 overflow-hidden px-4 py-2 transition-colors"
              exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <Image
                src={extractImageUrl(track.album.images, "sm")}
                className="size-12 shrink-0 rounded-sm object-cover"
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
                className="-mr-2 ml-auto shrink-0"
                onClick={() => onKeep(track.uri)}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {isFaded && (
        <div className="from-card pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t to-transparent lg:hidden" />
      )}
    </Card>
  );
};

export default CutList;
