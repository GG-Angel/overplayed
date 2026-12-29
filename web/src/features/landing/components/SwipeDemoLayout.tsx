import { type HTMLMotionProps, motion } from "framer-motion";
import type { TrackResponse } from "@/api/generated/model";
import CutPile from "./CutPile";

type SwipeDemoLayoutProps = Omit<HTMLMotionProps<"div">, "className"> & {
  cutTracks: TrackResponse[];
};

const SwipeDemoLayout = ({ cutTracks, ...props }: SwipeDemoLayoutProps) => (
  <>
    <motion.div className="flex flex-col items-center gap-6" {...props} />
    <CutPile tracks={cutTracks} />
  </>
);

export default SwipeDemoLayout;
