import { useState } from "react";
import type { TrackResponse } from "@/api/generated/model";
import carouselTracks from "@/assets/carousel-tracks.json";
import SwipeButtons from "@/features/swipe/components/SwipeButtons";
import SwipeCardStack from "@/features/swipe/components/SwipeCardStack";
import { shuffleArray } from "@/lib/utils";
import useSwipeDemo from "../hooks/useSwipeDemo";
import SwipeDemoLayout from "./SwipeDemoLayout";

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
    <SwipeDemoLayout
      cutTracks={cutTracks}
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
      <SwipeButtons
        onDislike={() => swipe("left")}
        onLike={() => swipe("right")}
        canSwipe={!isSwiping}
      />
    </SwipeDemoLayout>
  );
};

export default SwipeDemo;
