import type { UserSwipeMetricsResponse } from "@/api/generated/model";
import Card from "@/components/ui/cards/Card";
import CounterCard from "@/components/ui/cards/CounterCard";
import { formatCount, formatDuration } from "@/lib/utils";

type SwipeCountsProps = {
  metrics: UserSwipeMetricsResponse;
};

const SwipeCounts = ({ metrics }: SwipeCountsProps) => (
  <div className="flex flex-wrap gap-3">
    {metrics.time_saved_ms > 0 && (
      <Card tone="positive" className="flex-[2_1_16rem] flex-col justify-center">
        <p className="text-5xl tracking-tight font-semibold">
          {formatDuration(metrics.time_saved_ms)}
        </p>
        <p className="text-sm text-muted">of music you no longer have to skip</p>
      </Card>
    )}
    <div className="grid flex-[3_1_18rem] grid-cols-3 gap-3">
      <CounterCard
        label="Swiped"
        tone="muted"
        className="px-1"
        amount={formatCount(metrics.num_swipes)}
      />
      <CounterCard
        label="Cut"
        tone="negative"
        className="px-1"
        amount={formatCount(metrics.num_cuts)}
      />
      <CounterCard
        label="Kept"
        tone="muted"
        className="px-1"
        amount={formatCount(metrics.num_kept)}
      />
    </div>
  </div>
);

export default SwipeCounts;
