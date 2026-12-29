import { Heart, X } from "lucide-react";
import { type Swipe, splitSwipes } from "@/features/swipe/store/swipeStore";
import { cn } from "@/lib/utils";
import RecentSwipes from "./RecentSwipes";

interface SwipeProgressProps {
  swipes: Swipe[];
  total: number;
}

const SwipeProgress = ({ swipes, total }: SwipeProgressProps) => {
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
        "group relative -my-2 flex flex-col rounded-xl py-2 transition-colors",
        hasSwipes && "lg:hover:bg-card/50"
      )}
    >
      <div className="flex items-center gap-2">
        <p className="text-destructive text-right text-sm lg:min-w-12">{dislikes.length}</p>
        <X className="text-destructive shrink-0" />
        <div
          className="bg-card mx-2 flex h-1 w-full overflow-hidden rounded-full"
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
        <Heart className="text-primary size-4.75 shrink-0" />
        <p className="text-primary text-left text-sm lg:min-w-12">{likes.length}</p>
      </div>
      <p className="text-muted phone-landscape:hidden text-center text-sm">{remaining} left</p>
      {hasSwipes && (
        <div className="invisible absolute inset-x-0 top-full z-10 hidden pt-2 opacity-0 transition-[opacity,visibility] duration-150 group-hover:visible group-hover:opacity-100 group-hover:delay-150 group-focus:visible group-focus:opacity-100 lg:block">
          <RecentSwipes swipes={swipes} />
        </div>
      )}
    </section>
  );
};

export default SwipeProgress;
