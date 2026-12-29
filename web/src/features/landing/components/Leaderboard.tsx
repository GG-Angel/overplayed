import { useGetSwipeLeaderboard } from "@/api/generated/users";
import Image from "@/components/ui/Image";
import Skeleton from "@/components/ui/Skeleton";
import { fallbackImageUrl } from "@/lib/utils";

const MAX_ROWS = 5;

const LeaderboardRows = () => {
  const { data: leaderboard, isLoadingError } = useGetSwipeLeaderboard();

  if (isLoadingError) {
    return <p className="text-muted">Couldn't load the leaderboard.</p>;
  }
  if (!leaderboard) {
    return <Skeleton className="h-70" />;
  }

  if (leaderboard.length === 0) {
    return <p className="text-muted">Nobody yet. Start swiping to claim the top spot.</p>;
  }

  return (
    <ol className="divide-border border-border divide-y border-t">
      {leaderboard.slice(0, MAX_ROWS).map(({ user, metrics }, index) => {
        const name = user.display_name ?? "Unknown";

        return (
          <li key={user.id} className="flex items-center gap-3 py-3">
            <span className="text-muted w-4">{index + 1}</span>
            <Image
              src={fallbackImageUrl(user.picture_url)}
              className="size-8 rounded-full"
              alt=""
            />
            <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
            <span className="text-muted">
              {metrics.total_cuts.toLocaleString()} {metrics.total_cuts === 1 ? "cut" : "cuts"}
            </span>
          </li>
        );
      })}
    </ol>
  );
};

const Leaderboard = () => (
  <div className="flex min-w-0 flex-col gap-3">
    <h2 className="heading-3">Most ruthless swipers</h2>
    <LeaderboardRows />
  </div>
);

export default Leaderboard;
