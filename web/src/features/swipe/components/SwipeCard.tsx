import {
  animate,
  motion,
  type PanInfo,
  useMotionValue,
  useTransform,
  type ValueAnimationTransition,
} from "framer-motion";
import { type Ref, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import type { TrackResponse } from "@/api/generated/model";
import TrackCard from "@/components/playlist/TrackCard";
import { cn } from "@/lib/utils";
import SwipeCardDecisionOverlay from "./SwipeCardDecisionOverlay";

const FADE_DISTANCE = 150;
const EXIT_DISTANCE = 350;
const SWIPE_DISTANCE = 70;
const FLICK_VELOCITY = 500;

const VERTICAL_THROW_SECONDS = 0.1;
const SWIPE_TRANSITION: SwipeTransition = { duration: 0.3, ease: "easeOut" };
const SNAP_BACK_SPRING = { bounceStiffness: 400, bounceDamping: 25 };
const EXIT_ROTATE_DEGREES = 18;
const MOUNT_OFFSET = 20;

export type SwipeDirection = "left" | "right";

export type SwipeTransition = Pick<ValueAnimationTransition<number>, "duration" | "ease">;

export interface SwipeCardController {
  swipe: (direction: SwipeDirection, transition?: SwipeTransition) => void;
  isDragging: () => boolean;
}

interface SwipeCardProps {
  track: TrackResponse;
  className?: string;
  zIndex?: number;
  baseRotate?: number;
  isDragEnabled?: boolean;
  isTopCard?: boolean;
  ref?: Ref<SwipeCardController>;
  onSwipeStart?: () => void;
  onSwipeEnd?: (direction: SwipeDirection) => void;
}

const SwipeCard = ({
  track,
  onSwipeStart,
  onSwipeEnd,
  className,
  ref,
  zIndex = 0,
  baseRotate = 0,
  isDragEnabled = true,
  isTopCard = true,
}: SwipeCardProps) => {
  const isDraggingRef = useRef(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useMotionValue(baseRotate);

  const cardRotate = useTransform<number, number>(
    [x, rotate],
    ([xVal, rotateVal]) => rotateVal + (xVal / EXIT_DISTANCE) * EXIT_ROTATE_DEGREES
  );

  const likeOpacity = useTransform(x, [0, SWIPE_DISTANCE], [0, 1]);
  const dislikeOpacity = useTransform(x, [-SWIPE_DISTANCE, 0], [1, 0]);
  const cardOpacity = useTransform(
    x,
    [-EXIT_DISTANCE, -FADE_DISTANCE, FADE_DISTANCE, EXIT_DISTANCE],
    [0, 1, 1, 0]
  );

  useEffect(() => {
    const controls = animate(rotate, baseRotate, SWIPE_TRANSITION);
    return () => controls.stop();
  }, [baseRotate, rotate]);

  const handleSwipe = useCallback(
    (direction: SwipeDirection, transition = SWIPE_TRANSITION, velocityY = 0) => {
      onSwipeStart?.();
      const xTarget = direction === "right" ? EXIT_DISTANCE : -EXIT_DISTANCE;
      animate(y, y.get() + velocityY * VERTICAL_THROW_SECONDS, transition);
      animate(x, xTarget, {
        ...transition,
        onComplete: () => onSwipeEnd?.(direction),
      });
    },
    [onSwipeStart, onSwipeEnd, x, y]
  );

  const handleDragEnd = (_: PointerEvent, { velocity }: PanInfo) => {
    isDraggingRef.current = false;
    const isFlick = Math.abs(velocity.x) >= FLICK_VELOCITY;
    const isCommitted = isFlick ? velocity.x * x.get() > 0 : Math.abs(x.get()) >= SWIPE_DISTANCE;
    if (isCommitted) {
      handleSwipe(x.get() > 0 ? "right" : "left", SWIPE_TRANSITION, velocity.y);
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      swipe: handleSwipe,
      isDragging: () => isDraggingRef.current,
    }),
    [handleSwipe]
  );

  return (
    <motion.div
      drag={isDragEnabled}
      dragSnapToOrigin
      dragTransition={SNAP_BACK_SPRING}
      whileHover={isDragEnabled ? { cursor: "grab" } : undefined}
      whileTap={isDragEnabled ? { scale: 1.05, cursor: "grabbing" } : undefined}
      style={{ x, y, rotate: cardRotate, opacity: cardOpacity, zIndex }}
      initial={{ y: isTopCard ? -MOUNT_OFFSET : 0 }}
      animate={{ y: 0 }}
      onDragStart={() => {
        isDraggingRef.current = true;
      }}
      onDragEnd={handleDragEnd}
      onClickCapture={(event) => {
        if (x.get() !== 0 || y.get() !== 0) {
          event.preventDefault();
        }
      }}
      className={cn("relative origin-bottom touch-pan-y! transition-shadow", className)}
    >
      <TrackCard track={track} className="select-none" />
      <SwipeCardDecisionOverlay decision="like" opacity={likeOpacity} />
      <SwipeCardDecisionOverlay decision="dislike" opacity={dislikeOpacity} />
    </motion.div>
  );
};

export default SwipeCard;
