import Image from "@/components/ui/Image";
import type { Swipe } from "@/features/swipe/store/swipeStore";
import { cn, extractImageUrl } from "@/lib/utils";

const MAX_SWIPES = 10;

type RecentSwipesProps = {
  swipes: Swipe[];
  className?: string;
};

const RecentSwipes = ({ swipes, className }: RecentSwipesProps) => (
  <ul
    aria-label="Recent swipes"
    className={cn(
      "flex justify-center gap-2 rounded-xl border-2 border-faded bg-card p-3 shadow-2xl shadow-black",
      className
    )}
  >
    {swipes.slice(-MAX_SWIPES).map(({ item: track, decision }) => (
      <li key={track.uri} className="group/cover relative w-16">
        <Image
          src={extractImageUrl(track.album.images, "sm")}
          alt={`${track.name}, ${decision === "like" ? "liked" : "disliked"}`}
          className={cn(
            "aspect-square rounded-sm border-b-4",
            decision === "like" ? "border-primary" : "border-destructive"
          )}
        />
        <span
          aria-hidden="true"
          className="invisible group-hover/cover:visible absolute top-full left-1/2 z-10 mt-2 max-w-64 -translate-x-1/2 truncate rounded-md bg-foreground px-2 py-1 text-sm text-background pointer-events-none"
        >
          {track.name}
        </span>
      </li>
    ))}
  </ul>
);

export default RecentSwipes;
