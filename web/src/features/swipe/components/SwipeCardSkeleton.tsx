import Skeleton from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { SWIPE_CARD_WIDTH } from "./SwipeCardStack";

const SwipeCardSkeleton = () => (
  <Skeleton className={cn("box-content aspect-square rounded-xl pb-14", SWIPE_CARD_WIDTH)} />
);

export default SwipeCardSkeleton;
