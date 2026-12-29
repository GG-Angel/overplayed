import { cva, type VariantProps } from "class-variance-authority";
import { type ReactNode, useState } from "react";

const tooltipVariants = cva(
  "invisible opacity-0 scale-95 origin-top absolute top-full left-1/2 z-10 mt-2 max-w-64 -translate-x-1/2 truncate rounded-md bg-foreground px-2 py-1 text-sm text-background pointer-events-none transition-[opacity,visibility,scale] duration-150 group-hover/tooltip:visible group-hover/tooltip:opacity-100 group-hover/tooltip:scale-100 group-has-focus-visible/tooltip:visible group-has-focus-visible/tooltip:opacity-100 group-has-focus-visible/tooltip:scale-100 phone-landscape:hidden",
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
