import type { ReactNode } from "react";
import Card from "@/components/ui/cards/Card";
import { cn } from "@/lib/utils";

interface StatsSectionProps {
  title: string;
  subtitle: string;
  className?: string;
  children: ReactNode;
}

const StatsSection = ({ title, subtitle, className, children }: StatsSectionProps) => (
  <Card tone="muted" className={cn("flex-col gap-4", className)}>
    <div>
      <h2>{title}</h2>
      <p className="text-muted text-sm">{subtitle}</p>
    </div>
    {children}
  </Card>
);

export default StatsSection;
