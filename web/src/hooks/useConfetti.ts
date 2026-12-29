import confetti from "canvas-confetti";
import { useEffect } from "react";

interface ConfettiProps {
  enabled: boolean;
}

const useConfetti = ({ enabled = true }: ConfettiProps) => {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const common = { particleCount: 35, spread: 55, colors: ["#1ed760"] };
    const frame = () => {
      confetti({ ...common, angle: 60, origin: { x: 0 } });
      confetti({ ...common, angle: 120, origin: { x: 1 } });
    };
    frame();
  }, [enabled]);
};

export default useConfetti;
