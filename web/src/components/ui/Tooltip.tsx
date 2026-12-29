import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const HOVER_DELAYS = {
  short: "group-hover/tooltip:delay-100",
  long: "group-hover/tooltip:delay-500",
};

type TooltipProps = {
  label: string;
  children: ReactNode;
  hoverDelay?: keyof typeof HOVER_DELAYS;
};

const Tooltip = ({ label, children, hoverDelay = "long" }: TooltipProps) => (
  <div className="group/tooltip relative">
    {children}
    <span
      aria-hidden="true"
      className={cn(
        "invisible opacity-0 scale-95 origin-top absolute top-full left-1/2 z-10 mt-2 max-w-64 -translate-x-1/2 truncate rounded-md bg-foreground px-2 py-1 text-sm text-background pointer-events-none transition-[opacity,visibility,scale] duration-150 group-hover/tooltip:visible group-hover/tooltip:opacity-100 group-hover/tooltip:scale-100 group-has-focus-visible/tooltip:visible group-has-focus-visible/tooltip:opacity-100 group-has-focus-visible/tooltip:scale-100 phone-landscape:hidden",
        HOVER_DELAYS[hoverDelay]
      )}
    >
      {label}
    </span>
  </div>
);

export default Tooltip;
