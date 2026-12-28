import type { DecadeMetricsResponse } from "@/api/generated/model";
import { cn } from "@/lib/utils";
import StatsSection from "./StatsSection";

const SHOWN_DECADES = 5;

type DecadeChartProps = {
  decades: DecadeMetricsResponse[];
};

const DecadeChart = ({ decades }: DecadeChartProps) => {
  const shownDecades = decades
    .toSorted((a, b) => b.num_swipes - a.num_swipes)
    .slice(0, SHOWN_DECADES)
    .toSorted((a, b) => a.decade - b.decade);
  const worst = shownDecades.reduce((a, b) => (b.cut_rate > a.cut_rate ? b : a));

  return (
    <StatsSection
      title={`The ${worst.decade}s aged worst`}
      subtitle="Share of tracks cut, in your most swiped decades"
      className="md:flex-1"
    >
      <ul className="grid flex-1 grid-flow-col auto-cols-fr text-xs">
        {shownDecades.map(({ decade, cut_rate }) => (
          <li key={decade} className="flex flex-col items-center gap-1.5">
            <div className="flex h-36 w-full flex-col items-center justify-end gap-1 border-b border-faded">
              <p className="font-semibold">{Math.round(cut_rate * 100)}%</p>
              <div
                className={cn(
                  "w-6 rounded-t",
                  decade === worst.decade ? "bg-destructive" : "bg-muted"
                )}
                style={{ height: `${(cut_rate / worst.cut_rate) * 80}%` }}
              />
            </div>
            <p className="text-muted">{decade}s</p>
          </li>
        ))}
      </ul>
    </StatsSection>
  );
};

export default DecadeChart;
