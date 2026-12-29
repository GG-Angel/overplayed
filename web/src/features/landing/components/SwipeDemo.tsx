import { motion } from "framer-motion";
import { Heart, X } from "lucide-react";
import { useState } from "react";
import type { TrackResponse } from "@/api/generated/model";
import carouselTracks from "@/assets/carousel-tracks.json";
import IconButton from "@/components/ui/buttons/IconButton";
import SwipeCardStack from "@/features/swipe/components/SwipeCardStack";
import { shuffleArray } from "@/lib/utils";
import useSwipeDemo from "../hooks/useSwipeDemo";
import CutPile from "./CutPile";

const CAROUSEL_TRACKS: TrackResponse[] = carouselTracks;

const SwipeDemo = () => {
  const [tracks] = useState(() => shuffleArray(CAROUSEL_TRACKS));
  const {
    topCardRef,
    deck,
    cutTracks,
    isSwiping,
    swipe,
    handleSwipeStart,
    handleSwipeEnd,
    pauseAutoSwipe,
    resumeAutoSwipe,
  } = useSwipeDemo(tracks);

  return (
    <>
      <motion.div
        className="flex flex-col items-center gap-6"
        onPointerDown={pauseAutoSwipe}
        onHoverEnd={resumeAutoSwipe}
      >
        <SwipeCardStack
          className="touch-pan-y"
          topCardRef={topCardRef}
          tracks={deck}
          canSwipe={!isSwiping}
          onSwipeStart={handleSwipeStart}
          onSwipeEnd={handleSwipeEnd}
        />
        <div className="flex gap-3">
          <IconButton
            aria-label="Remove"
            icon={X}
            variant="red"
            onClick={() => swipe("left")}
            disabled={isSwiping}
          />
          <IconButton
            aria-label="Keep"
            icon={Heart}
            variant="green"
            onClick={() => swipe("right")}
            disabled={isSwiping}
          />
        </div>
      </motion.div>
      <CutPile tracks={cutTracks} />
    </>
  );
};

export default SwipeDemo;
