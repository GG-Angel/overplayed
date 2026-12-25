import { useState } from "react";
import type { TrackResponse } from "@/api/generated/model";
import carouselTracks from "@/assets/carousel-tracks.json";
import { shuffleArray } from "@/lib/utils";
import useAutoSwipe from "../hooks/useAutoSwipe";
import SwipeCardStack from "./SwipeCardStack";

const CAROUSEL_TRACKS: TrackResponse[] = carouselTracks;

const ExampleCards = () => {
  const [tracks] = useState(() => shuffleArray(CAROUSEL_TRACKS));
  const { currentCardRef, displayedTracks, moveToNextTrack } = useAutoSwipe(tracks);

  return (
    <SwipeCardStack
      topCardRef={currentCardRef}
      tracks={displayedTracks}
      onSwipeEnd={moveToNextTrack}
    />
  );
};

export default ExampleCards;
