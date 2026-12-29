import type { UserSwipeMetricsResponse } from "@/api/generated/model";
import CountUp from "@/components/ui/CountUp";
import Card from "@/components/ui/cards/Card";
import CounterCard from "@/components/ui/cards/CounterCard";
import { formatDuration } from "@/lib/utils";

interface SwipeCountsProps {
  metrics: UserSwipeMetricsResponse;
}

const SwipeCounts = ({ metrics }: SwipeCountsProps) => (
  <div className="flex flex-col gap-3 md:flex-row">
    {metrics.time_saved_ms > 0 && (
      <Card tone="positive" className="flex-col justify-center md:flex-2">
        <p className="text-5xl font-semibold tracking-tight">
          <CountUp value={metrics.time_saved_ms} format={formatDuration} />
        </p>
        <p className="text-muted text-sm">of music you no longer have to skip</p>
      </Card>
    )}
    <div className="xs:grid-cols-3 xs:gap-3 grid gap-2 md:flex-3">
      <CounterCard label="Swiped" tone="muted" amount={metrics.num_swipes} />
      <CounterCard label="Cut" tone="muted" amount={metrics.num_cuts} />
      <CounterCard label="Kept" tone="muted" amount={metrics.num_kept} />
    </div>
  </div>
);

export default SwipeCounts;
