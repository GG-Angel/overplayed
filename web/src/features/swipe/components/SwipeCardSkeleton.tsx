import Skeleton from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { SWIPE_CARD_WIDTH } from "./SwipeCardStack";

const SwipeCardSkeleton = () => (
  <Skeleton className={cn("box-content aspect-square pb-14 rounded-xl", SWIPE_CARD_WIDTH)} />
);

export default SwipeCardSkeleton;
