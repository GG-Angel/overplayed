import type { UserSwipeMetricsResponse } from "@/api/generated/model";
import CountUp from "@/components/ui/CountUp";
import Card from "@/components/ui/cards/Card";
import CounterCard from "@/components/ui/cards/CounterCard";
import { formatDuration } from "@/lib/utils";

type SwipeCountsProps = {
  metrics: UserSwipeMetricsResponse;
};

const SwipeCounts = ({ metrics }: SwipeCountsProps) => (
  <div className="flex flex-col md:flex-row gap-3">
    {metrics.time_saved_ms > 0 && (
      <Card tone="positive" className="md:flex-2 flex-col justify-center">
        <p className="text-5xl tracking-tight font-semibold">
          <CountUp value={metrics.time_saved_ms} format={formatDuration} />
        </p>
        <p className="text-sm text-muted">of music you no longer have to skip</p>
      </Card>
    )}
    <div className="grid md:flex-3 gap-2 xs:grid-cols-3 xs:gap-3">
      <CounterCard label="Swiped" tone="muted" amount={metrics.num_swipes} />
      <CounterCard label="Cut" tone="muted" amount={metrics.num_cuts} />
      <CounterCard label="Kept" tone="muted" amount={metrics.num_kept} />
    </div>
  </div>
);

export default SwipeCounts;
