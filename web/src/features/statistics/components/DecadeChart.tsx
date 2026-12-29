import type { CutDecadeResponse } from "@/api/generated/model";
import { cn } from "@/lib/utils";
import StatsSection from "./StatsSection";

const SHOWN_DECADES = 4;

interface DecadeChartProps {
  decades: CutDecadeResponse[];
}

const DecadeChart = ({ decades }: DecadeChartProps) => {
  const totalCuts = decades.reduce((sum, { num_cuts }) => sum + num_cuts, 0);
  const shownDecades = decades
    .toSorted((a, b) => b.num_cuts - a.num_cuts)
    .slice(0, SHOWN_DECADES)
    .toSorted((a, b) => a.decade - b.decade);
  const worst = shownDecades.reduce((a, b) => (b.num_cuts > a.num_cuts ? b : a));

  return (
    <StatsSection
      title={`The ${worst.decade}s aged worst`}
      subtitle="You cut this decade the most."
      className="md:flex-1"
    >
      <ul className="grid flex-1 auto-cols-fr grid-flow-col text-xs">
        {shownDecades.map(({ decade, num_cuts }) => (
          <li key={decade} className="flex flex-col items-center gap-1.5">
            <div className="border-faded flex h-36 w-full flex-col items-center justify-end gap-1 border-b">
              <p className="font-semibold">{Math.round((num_cuts / totalCuts) * 100)}%</p>
              <svg
                aria-hidden="true"
                height={`${(num_cuts / worst.num_cuts) * 80}%`}
                className={cn("w-6 rounded-t", decade === worst.decade ? "bg-primary" : "bg-muted")}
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
