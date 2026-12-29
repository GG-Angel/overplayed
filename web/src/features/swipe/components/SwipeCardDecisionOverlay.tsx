import { cva } from "class-variance-authority";
import { type MotionValue, motion } from "framer-motion";
import { Heart, X } from "lucide-react";
import type { Swipe } from "@/features/swipe/store/swipeStore";

const overlayVariants = cva(
  "pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-linear-to-t",
  {
    variants: {
      decision: {
        like: "text-accent from-accent/50",
        dislike: "text-destructive from-destructive/50",
      },
    },
  }
);

interface SwipeCardDecisionOverlayProps {
  decision: Swipe["decision"];
  opacity: MotionValue<number>;
}

const SwipeCardDecisionOverlay = ({ decision, opacity }: SwipeCardDecisionOverlayProps) => {
  const Icon = decision === "like" ? Heart : X;

  return (
    <motion.div style={{ opacity }} className={overlayVariants({ decision })}>
      <Icon
        fill="currentColor"
        fillOpacity={0.6}
        className="size-1/3 drop-shadow-lg drop-shadow-black/50"
      />
    </motion.div>
  );
};

export default SwipeCardDecisionOverlay;
