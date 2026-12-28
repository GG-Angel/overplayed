import {
  animate,
  motion,
  type PanInfo,
  useMotionValue,
  useTransform,
  type ValueAnimationTransition,
} from "framer-motion";
import { Heart, X } from "lucide-react";
import { type Ref, useCallback, useEffect, useImperativeHandle } from "react";
import type { TrackResponse } from "@/api/generated/model";
import TrackCard from "@/components/playlist/TrackCard";
import { cn } from "@/lib/utils";
import SwipeCardDecisionOverlay from "./SwipeCardDecisionOverlay";

const OPACITY_DISTANCE = 200;
const SWIPE_DISTANCE = 70;
const FLICK_VELOCITY = 500;

const SWIPE_TRANSITION: SwipeTransition = { duration: 0.3, ease: "easeOut" };
const ROTATE_AMOUNT = 5;
const MOUNT_OFFSET = 20;

export type SwipeDirection = "left" | "right";

export type SwipeTransition = Pick<ValueAnimationTransition<number>, "duration" | "ease">;

export type SwipeCardController = {
  swipe: (direction: SwipeDirection, transition?: SwipeTransition) => void;
};

type SwipeCardProps = {
  track: TrackResponse;
  className?: string;
  zIndex?: number;
  baseRotate?: number;
  isDragEnabled?: boolean;
  isTopCard?: boolean;
  ref?: Ref<SwipeCardController>;
  onSwipeStart?: () => void;
  onSwipeEnd?: (direction: SwipeDirection) => void;
};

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
  const x = useMotionValue(0);
  const rotate = useMotionValue(baseRotate);

  const cardRotate = useTransform<number, number>([x, rotate], ([xVal, rotateVal]) => {
    const clamped = Math.max(-OPACITY_DISTANCE, Math.min(OPACITY_DISTANCE, xVal));
    return rotateVal + (clamped / OPACITY_DISTANCE) * ROTATE_AMOUNT;
  });

  const likeOpacity = useTransform(x, [0, SWIPE_DISTANCE], [0, 1]);
  const dislikeOpacity = useTransform(x, [-SWIPE_DISTANCE, 0], [1, 0]);
  const cardOpacity = useTransform(
    x,
    [-OPACITY_DISTANCE, -SWIPE_DISTANCE, SWIPE_DISTANCE, OPACITY_DISTANCE],
    [0, 1, 1, 0]
  );

  useEffect(() => {
    const controls = animate(rotate, baseRotate, SWIPE_TRANSITION);
    return () => controls.stop();
  }, [baseRotate, rotate]);

  const handleSwipe = useCallback(
    (direction: SwipeDirection, transition = SWIPE_TRANSITION) => {
      onSwipeStart?.();
      const xTarget = direction === "right" ? OPACITY_DISTANCE : -OPACITY_DISTANCE;
      animate(x, xTarget, {
        ...transition,
        onComplete: () => onSwipeEnd?.(direction),
      });
    },
    [onSwipeStart, onSwipeEnd, x]
  );

  const handleDragEnd = (_: PointerEvent, { velocity }: PanInfo) => {
    const isFlick = Math.abs(velocity.x) >= FLICK_VELOCITY;
    const isCommitted = isFlick ? velocity.x * x.get() > 0 : Math.abs(x.get()) >= SWIPE_DISTANCE;
    if (isCommitted) handleSwipe(x.get() > 0 ? "right" : "left");
  };

  useImperativeHandle(
    ref,
    () => ({
      swipe: handleSwipe,
    }),
    [handleSwipe]
  );

  return (
    <motion.div
      drag={isDragEnabled ? "x" : false}
      dragElastic={1}
      dragConstraints={{ left: 0, right: 0 }}
      whileHover={isDragEnabled ? { cursor: "grab" } : undefined}
      whileTap={isDragEnabled ? { scale: 1.05, cursor: "grabbing" } : undefined}
      style={{ x: x, rotate: cardRotate, opacity: cardOpacity, zIndex }}
      initial={{ y: isTopCard ? -MOUNT_OFFSET : 0 }}
      animate={{ y: 0 }}
      onDragEnd={handleDragEnd}
      onClickCapture={(event) => {
        if (x.get() !== 0) event.preventDefault();
      }}
      className={cn("relative origin-bottom transition-shadow", className)}
    >
      <TrackCard track={track} className="select-none" />
      <SwipeCardDecisionOverlay
        icon={Heart}
        opacity={likeOpacity}
        className="text-accent from-accent/50"
      />
      <SwipeCardDecisionOverlay
        icon={X}
        opacity={dislikeOpacity}
        className="text-destructive from-destructive/50"
      />
    </motion.div>
  );
};

export default SwipeCard;
