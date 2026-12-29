import Skeleton from "@/components/ui/Skeleton";
import SwipeButtonsLayout from "@/features/swipe/components/SwipeButtonsLayout";
import SwipeCardSkeleton from "@/features/swipe/components/SwipeCardSkeleton";
import SwipeDemoLayout from "./SwipeDemoLayout";

const SwipeDemoSkeleton = () => (
  <SwipeDemoLayout cutTracks={[]}>
    <SwipeCardSkeleton />
    <SwipeButtonsLayout
      left={<Skeleton className="size-17 rounded-full" />}
      right={<Skeleton className="size-17 rounded-full" />}
    />
  </SwipeDemoLayout>
);

export default SwipeDemoSkeleton;
