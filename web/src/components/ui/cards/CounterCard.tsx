import { cn, formatCount } from "@/lib/utils";
import CountUp from "../CountUp";
import Card, { type CardProps } from "./Card";

type CounterCardProps = CardProps & {
  amount: number;
  label: string;
  className?: string;
};

const CounterCard = ({ amount, label, className, ...props }: CounterCardProps) => (
  <Card
    className={cn(
      "xs:flex-col xs:justify-center xs:px-1 xs:py-4 flex-1 items-center justify-between py-2",
      className
    )}
    {...props}
  >
    <p className="text-sm font-medium text-current/60">{label}</p>
    <data className="xs:text-4xl text-2xl font-semibold tracking-tight" value={amount}>
      <CountUp value={amount} format={(count) => formatCount(Math.round(count))} />
    </data>
  </Card>
);

export default CounterCard;
