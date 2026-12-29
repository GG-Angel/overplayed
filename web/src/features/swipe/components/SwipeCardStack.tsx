import { AnimatePresence } from "framer-motion";
import type { RefObject } from "react";
import type { TrackResponse } from "@/api/generated/model";
import { cn } from "@/lib/utils";
import SwipeCard, { type SwipeCardController, type SwipeDirection } from "./SwipeCard";

const STACK_ROTATE_DEGREES = 3;
export const SWIPE_CARD_WIDTH =
  "w-[min(16rem,100cqh-3.5rem)] sm:w-[min(18rem,100cqh-3.5rem)] lg:w-[min(21rem,100cqh-3.5rem)]";

interface SwipeCardStackProps {
  className?: string;
  tracks: TrackResponse[];
  topCardRef?: RefObject<SwipeCardController | null>;
  canSwipe?: boolean;
  onSwipeStart?: () => void;
  onSwipeEnd?: (direction: SwipeDirection) => void;
}

const SwipeCardStack = ({
  className,
  tracks,
  topCardRef,
  onSwipeStart,
  onSwipeEnd,
  canSwipe = true,
}: SwipeCardStackProps) => {
  return (
    <AnimatePresence>
      <div className={cn("grid touch-none place-items-end", className)}>
        {tracks.map((track, i) => {
          const isTopCard = i === 0;
          return (
            <SwipeCard
              className={cn("col-start-1 row-start-1", SWIPE_CARD_WIDTH)}
              ref={isTopCard ? topCardRef : undefined}
              key={track.uri}
              track={track}
              onSwipeStart={onSwipeStart}
              onSwipeEnd={onSwipeEnd}
              isDragEnabled={isTopCard && canSwipe}
              isTopCard={isTopCard}
              baseRotate={isTopCard ? 0 : (i % 2 === 0 ? 1 : -1) * STACK_ROTATE_DEGREES}
              zIndex={tracks.length - i}
            />
          );
        })}
      </div>
    </AnimatePresence>
  );
};

export default SwipeCardStack;
