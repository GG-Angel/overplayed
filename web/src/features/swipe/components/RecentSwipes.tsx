import Image from "@/components/ui/Image";
import Tooltip from "@/components/ui/Tooltip";
import type { Swipe } from "@/features/swipe/store/swipeStore";
import { cn, extractImageUrl } from "@/lib/utils";

const MAX_SWIPES = 10;

interface RecentSwipesProps {
  swipes: Swipe[];
  className?: string;
}

const RecentSwipes = ({ swipes, className }: RecentSwipesProps) => (
  <ul
    aria-label="Recent swipes"
    className={cn(
      "border-faded bg-card flex justify-center gap-2 rounded-xl border-2 p-3 shadow-2xl shadow-black",
      className
    )}
  >
    {swipes.slice(-MAX_SWIPES).map(({ item: track, decision }) => (
      <li key={track.uri} className="w-16">
        <Tooltip label={track.name} hoverDelay="short">
          <Image
            src={extractImageUrl(track.album.images, "sm")}
            alt={`${track.name}, ${decision === "like" ? "liked" : "disliked"}`}
            className={cn(
              "aspect-square rounded-sm border-b-4",
              decision === "like" ? "border-primary" : "border-destructive"
            )}
          />
        </Tooltip>
      </li>
    ))}
  </ul>
);

export default RecentSwipes;
