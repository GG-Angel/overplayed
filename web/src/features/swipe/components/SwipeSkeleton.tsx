import Skeleton from "@/components/ui/Skeleton";
import SwipeButtonsLayout from "./SwipeButtonsLayout";
import SwipeCardSkeleton from "./SwipeCardSkeleton";
import SwipePageLayout from "./SwipePageLayout";

const SwipeSkeleton = () => (
  <SwipePageLayout
    progress={<Skeleton className="phone-landscape:h-6 h-11" />}
    card={<SwipeCardSkeleton />}
    buttons={
      <SwipeButtonsLayout
        splitInLandscape
        left={
          <>
            <Skeleton className="size-14 rounded-full" />
            <Skeleton className="size-17 rounded-full" />
          </>
        }
        right={
          <>
            <Skeleton className="size-17 rounded-full" />
            <Skeleton className="size-14 rounded-full" />
          </>
        }
      />
    }
    actions={<Skeleton className="phone-landscape:size-14 h-7 w-48 rounded-full" />}
    player={
      <Skeleton className="phone-landscape:size-14 phone-landscape:mx-auto phone-landscape:rounded-full h-15" />
    }
  />
);

export default SwipeSkeleton;
