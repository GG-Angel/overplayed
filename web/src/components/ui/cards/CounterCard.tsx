import { cn } from "@/lib/utils";
import Card, { type CardProps } from "./Card";

type CounterCardProps = CardProps & {
  amount: number | string;
  label: string;
  className?: string;
};

const CounterCard = ({ amount, label, className, ...props }: CounterCardProps) => (
  <Card className={cn("flex flex-1 flex-col justify-center items-center", className)} {...props}>
    <p className="text-sm font-medium text-current/60">{label}</p>
    <data className="text-3xl xs:text-4xl tracking-tight font-semibold" value={amount}>
      {amount}
    </data>
  </Card>
);

export default CounterCard;
