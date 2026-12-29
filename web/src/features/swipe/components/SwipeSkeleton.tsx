import Page from "@/components/layout/Page";
import Skeleton from "@/components/ui/Skeleton";

const SwipeSkeleton = () => (
  <Page className="items-center h-full gap-3 sm:gap-4 py-2 sm:py-6">
    <Skeleton className="w-full max-w-3xl h-11 phone-landscape:hidden" />
    <div className="flex-1 flex flex-col items-center justify-center gap-4 sm:gap-6 min-h-0">
      <Skeleton className="w-64 sm:w-72 lg:w-84 h-78 sm:h-86 lg:h-98" />
      <div className="flex flex-col items-center gap-3 shrink-0 phone-landscape:hidden">
        <div className="flex items-end gap-3">
          <Skeleton className="size-14 rounded-full" />
          <Skeleton className="size-17 rounded-full" />
          <Skeleton className="size-17 rounded-full" />
          <Skeleton className="size-14 rounded-full" />
        </div>
        <Skeleton className="w-48 h-7 rounded-full" />
      </div>
    </div>
    <Skeleton className="w-full max-w-3xl h-15 shrink-0 phone-landscape:hidden" />
  </Page>
);

export default SwipeSkeleton;
