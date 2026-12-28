import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { TrackResponse } from "@/api/generated/model";
import type { SwipeCardController, SwipeDirection } from "@/features/swipe/components/SwipeCard";
import { sliceArrayWrapped } from "@/lib/utils";

const CARD_STACK_HEIGHT = 3;
const STARTING_CUTS = 9;
const AUTO_SWIPE_INTERVAL_MS = 1750;
const CUT_CHANCE = 0.5;

const useSwipeDemo = (tracks: TrackResponse[]) => {
  const topCardRef = useRef<SwipeCardController | null>(null);
  const reducedMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(STARTING_CUTS);
  const [cutTracks, setCutTracks] = useState(() => tracks.slice(0, STARTING_CUTS));
  const [isSwiping, setIsSwiping] = useState(false);
  const [isVisitorPlaying, setIsVisitorPlaying] = useState(false);
  const isAutoSwiping = !isVisitorPlaying && !reducedMotion;

  const deck = sliceArrayWrapped(tracks, currentIndex, currentIndex + CARD_STACK_HEIGHT);

  useEffect(() => {
    if (!isAutoSwiping) return;

    const intervalId = setInterval(() => {
      topCardRef.current?.swipe(Math.random() < CUT_CHANCE ? "left" : "right");
    }, AUTO_SWIPE_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [isAutoSwiping]);

  const swipe = (direction: SwipeDirection) => {
    if (!isSwiping) topCardRef.current?.swipe(direction);
  };

  const handleSwipeEnd = (direction: SwipeDirection) => {
    if (direction === "left") setCutTracks((prev) => [...prev, deck[0]]);
    setCurrentIndex((prev) => prev + 1);
    setIsSwiping(false);
  };

  return {
    topCardRef,
    deck,
    cutTracks,
    isSwiping,
    swipe,
    handleSwipeStart: () => setIsSwiping(true),
    handleSwipeEnd,
    pauseAutoSwipe: () => setIsVisitorPlaying(true),
    resumeAutoSwipe: () => setIsVisitorPlaying(false),
  };
};

export default useSwipeDemo;
