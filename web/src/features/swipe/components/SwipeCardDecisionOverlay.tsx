import { cva } from "class-variance-authority";
import { type MotionValue, motion } from "framer-motion";
import { Heart, X } from "lucide-react";
import type { Swipe } from "@/features/swipe/store/swipeStore";

const overlayVariants = cva(
  "pointer-events-none absolute inset-0 flex justify-center items-center bg-linear-to-t rounded-xl",
  {
    variants: {
      decision: {
        like: "text-accent from-accent/50",
        dislike: "text-destructive from-destructive/50",
      },
    },
  }
);

type SwipeCardDecisionOverlayProps = {
  decision: Swipe["decision"];
  opacity: MotionValue<number>;
};

const SwipeCardDecisionOverlay = ({ decision, opacity }: SwipeCardDecisionOverlayProps) => {
  const Icon = decision === "like" ? Heart : X;

  return (
    <motion.div style={{ opacity }} className={overlayVariants({ decision })}>
      <Icon
        fill="currentColor"
        fillOpacity={0.6}
        className="drop-shadow-black/50 drop-shadow-lg size-1/3"
      />
    </motion.div>
  );
};

export default SwipeCardDecisionOverlay;
