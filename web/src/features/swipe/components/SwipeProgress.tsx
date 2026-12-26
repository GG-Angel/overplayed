import { Heart, X } from "lucide-react";
import { type Swipe, splitSwipes } from "@/features/swipe/store/swipeStore";
import { cn } from "@/lib/utils";
import RecentSwipes from "./RecentSwipes";

type SwipeProgressProps = {
  swipes: Swipe[];
  total: number;
  className?: string;
};

const SwipeProgress = ({ swipes, total, className }: SwipeProgressProps) => {
  const { likes, dislikes } = splitSwipes(swipes);
  const hasSwipes = swipes.length > 0;
  const toPercent = (value: number) => (total > 0 ? (value / total) * 100 : 0);
  const remaining = Math.max(total - swipes.length, 0);

  const segments = [
    { key: "dislikes", width: toPercent(dislikes.length), className: "bg-destructive" },
    {
      key: "likes",
      width: toPercent(likes.length),
      className: "bg-primary",
      style: { marginLeft: dislikes.length > 0 ? "2px" : "0" },
    },
  ];

  return (
    <section
      aria-label="Swipe progress"
      tabIndex={hasSwipes ? 0 : undefined}
      className={cn(
        "group relative flex flex-col -my-2 py-2 rounded-xl transition-colors",
        hasSwipes && "lg:hover:bg-card/50",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <p className="text-destructive sm:min-w-12 phone-landscape:min-w-0 text-right text-sm">
          {dislikes.length}
        </p>
        <X className="text-destructive shrink-0" />
        <div
          className="flex mx-2 h-1 w-full overflow-hidden rounded-full bg-card"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={swipes.length}
          aria-label="Swipe progress"
        >
          {segments.map(({ key, width, style, className }) => (
            <div
              key={key}
              className={`h-full rounded transition-all duration-300 ${className}`}
              style={{ width: `${width}%`, ...style }}
            />
          ))}
        </div>
        <Heart className="size-4.75 text-primary shrink-0" />
        <p className="text-primary sm:min-w-12 phone-landscape:min-w-0 text-left text-sm">
          {likes.length}
        </p>
      </div>
      <p className="text-center text-sm text-muted phone-landscape:hidden">{remaining} left</p>
      {hasSwipes && (
        <div className="hidden lg:block invisible opacity-0 absolute top-full inset-x-0 z-10 pt-2 transition-[opacity,visibility] duration-150 group-hover:visible group-hover:opacity-100 group-hover:delay-150 group-focus:visible group-focus:opacity-100">
          <RecentSwipes swipes={swipes} />
        </div>
      )}
    </section>
  );
};

export default SwipeProgress;
