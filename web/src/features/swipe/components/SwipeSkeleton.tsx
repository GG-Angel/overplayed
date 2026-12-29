import Skeleton from "@/components/ui/Skeleton";
import SwipeButtonsLayout from "./SwipeButtonsLayout";
import SwipeCardSkeleton from "./SwipeCardSkeleton";
import SwipePageLayout from "./SwipePageLayout";

const SwipeSkeleton = () => (
  <SwipePageLayout
    progress={<Skeleton className="h-11 phone-landscape:h-6" />}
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
    actions={<Skeleton className="w-48 h-7 rounded-full phone-landscape:size-14" />}
    player={
      <Skeleton className="h-15 phone-landscape:size-14 phone-landscape:mx-auto phone-landscape:rounded-full" />
    }
  />
);

export default SwipeSkeleton;
