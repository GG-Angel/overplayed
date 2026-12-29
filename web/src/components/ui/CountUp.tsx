import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { useEffect, useRef } from "react";

const START_FRACTION = 0.8;
const DURATION_SECONDS = 1;

interface CountUpProps {
  value: number;
  format: (value: number) => string;
}

const CountUp = ({ value, format }: CountUpProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true });
  const reducedMotion = useReducedMotion();
  const count = useMotionValue(reducedMotion ? value : value * START_FRACTION);
  const text = useTransform(count, format);

  useEffect(() => {
    if (!isInView) {
      return;
    }
    const animation = animate(count, value, {
      duration: reducedMotion ? 0 : DURATION_SECONDS,
      ease: "easeOut",
    });
    return () => animation.stop();
  }, [isInView, reducedMotion, count, value]);

  return (
    <motion.span ref={ref} className="tabular-nums">
      {text}
    </motion.span>
  );
};

export default CountUp;
