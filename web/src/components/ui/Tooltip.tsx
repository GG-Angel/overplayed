import { cva, type VariantProps } from "class-variance-authority";
import { type ReactNode, useState } from "react";

const tooltipVariants = cva(
  "bg-foreground text-background phone-landscape:hidden pointer-events-none invisible absolute top-full left-1/2 z-10 mt-2 max-w-64 origin-top -translate-x-1/2 scale-95 truncate rounded-md px-2 py-1 text-sm opacity-0 transition-[opacity,visibility,scale] duration-150 group-hover/tooltip:visible group-hover/tooltip:scale-100 group-hover/tooltip:opacity-100 group-has-focus-visible/tooltip:visible group-has-focus-visible/tooltip:scale-100 group-has-focus-visible/tooltip:opacity-100",
  {
    variants: {
      hoverDelay: {
        short: "group-hover/tooltip:delay-100",
        long: "group-hover/tooltip:delay-500",
      },
    },
    defaultVariants: { hoverDelay: "long" },
  }
);

type TooltipProps = VariantProps<typeof tooltipVariants> & {
  label: string;
  children: ReactNode;
};

const Tooltip = ({ label, children, hoverDelay }: TooltipProps) => {
  const [isDismissed, setIsDismissed] = useState(false);

  return (
    <div
      className="group/tooltip relative"
      onPointerDown={() => setIsDismissed(true)}
      onPointerLeave={() => setIsDismissed(false)}
    >
      {children}
      {!isDismissed && (
        <span aria-hidden="true" className={tooltipVariants({ hoverDelay })}>
          {label}
        </span>
      )}
    </div>
  );
};

export default Tooltip;
