import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import type { TrackResponse } from "@/api/generated/model";
import TrackCard from "@/components/playlist/TrackCard";

const DROP_HEIGHT = 160;
const SPOTS = [
  { left: 4, bottom: -46, rotate: -14 },
  { left: 15, bottom: -70, rotate: 9 },
  { left: 27, bottom: -38, rotate: -7 },
  { left: 38, bottom: -78, rotate: 16 },
  { left: 50, bottom: -52, rotate: -4 },
  { left: 62, bottom: -74, rotate: 11 },
  { left: 73, bottom: -40, rotate: -12 },
  { left: 85, bottom: -66, rotate: 7 },
  { left: 96, bottom: -44, rotate: -9 },
  { left: 9, bottom: 14, rotate: 21 },
  { left: 33, bottom: 18, rotate: -18 },
  { left: 56, bottom: 10, rotate: 13 },
  { left: 79, bottom: 20, rotate: -21 },
  { left: 21, bottom: 26, rotate: 6 },
  { left: 45, bottom: 30, rotate: -10 },
  { left: 68, bottom: 28, rotate: 18 },
  { left: 91, bottom: 16, rotate: -5 },
];

type CutPileProps = {
  tracks: TrackResponse[];
};

const CutPile = ({ tracks }: CutPileProps) => {
  const numBuried = Math.max(0, tracks.length - SPOTS.length);

  return (
    <MotionConfig reducedMotion="user">
      <div
        inert
        data-testid="cut-pile"
        className="relative col-span-full justify-self-stretch mx-[calc(50%-50vw)] h-60 lg:h-76 [clip-path:inset(-10rem_0_0)] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-border"
      >
        <AnimatePresence>
          {tracks.slice(numBuried).map((track, i) => {
            const cutNumber = numBuried + i;
            const { left, bottom, rotate } = SPOTS[cutNumber % SPOTS.length];

            return (
              <motion.div
                key={cutNumber}
                className="absolute w-34 lg:w-44 -translate-x-1/2"
                style={{ left: `${left}%`, bottom }}
                initial={{ opacity: 0, y: -DROP_HEIGHT, rotate: 0 }}
                animate={{ opacity: 1, y: 0, rotate }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
              >
                <TrackCard
                  track={track}
                  padding="sm"
                  className="gap-2 text-sm shadow-2xl shadow-black"
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default CutPile;
