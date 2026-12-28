import type { DecadeMetricsResponse } from "@/api/generated/model";
import { cn } from "@/lib/utils";
import StatsSection from "./StatsSection";

const MAX_FULL_LABELS = 8;

type DecadeChartProps = {
  decades: DecadeMetricsResponse[];
};

const DecadeChart = ({ decades }: DecadeChartProps) => {
  const worst = decades.reduce((a, b) => (b.cut_rate > a.cut_rate ? b : a));
  const hasManyDecades = decades.length > MAX_FULL_LABELS;

  return (
    <StatsSection
      title={`The ${worst.decade}s aged worst`}
      subtitle="Share of tracks cut, by decade"
      className="md:flex-1"
    >
      <ul className="grid flex-1 grid-flow-col auto-cols-fr text-xs">
        {decades.map(({ decade, cut_rate }) => (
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
            <p className="text-muted">
              <span className={cn("max-sm:hidden", hasManyDecades && "hidden")}>
                {Math.floor(decade / 100)}
              </span>
              {String(decade).slice(-2)}s
            </p>
          </li>
        ))}
      </ul>
    </StatsSection>
  );
};

export default DecadeChart;
