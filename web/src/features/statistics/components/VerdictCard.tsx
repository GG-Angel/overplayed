import Card from "@/components/ui/cards/Card";
import { cn, formatPercentage } from "@/lib/utils";

const VERDICT_MARGIN = 0.05;

const getVerdict = (difference: number) => {
  if (difference > VERDICT_MARGIN) {
    return {
      title: "You're a ruthless swiper",
      description: "You cut more of your songs than most people.",
    };
  }
  if (difference < -VERDICT_MARGIN) {
    return {
      title: "You're a forgiving swiper",
      description: "You cut fewer of your songs than most people.",
    };
  }
  return {
    title: "You're a balanced swiper",
    description: "You cut about as many of your songs as everyone else.",
  };
};

type VerdictCardProps = {
  userCutRate: number;
  globalCutRate: number;
};

const VerdictCard = ({ userCutRate, globalCutRate }: VerdictCardProps) => {
  const { title, description } = getVerdict(userCutRate - globalCutRate);
  const bars = [
    { label: "Your cut rate", cutRate: userCutRate, barClassName: "bg-destructive" },
    { label: "Everyone's cut rate", cutRate: globalCutRate, barClassName: "bg-muted" },
  ];

  return (
    <Card radius="lg" className="flex-col md:flex-row md:items-center gap-5 md:gap-10 md:p-6">
      <div className="flex-1">
        <h2>{title}</h2>
        <p className="text-muted">{description}</p>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        {bars.map(({ label, cutRate, barClassName }) => (
          <div key={label}>
            <div className="flex justify-between gap-3 text-sm mb-1">
              <p>{label}</p>
              <p className="font-semibold">{formatPercentage(cutRate)}</p>
            </div>
            <div className="h-3 rounded bg-faded">
              <div
                className={cn("h-full rounded", barClassName)}
                style={{ width: formatPercentage(cutRate) }}
              />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};

export default VerdictCard;
