import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type PillButtonProps = {
  icon: ReactNode;
  children: ReactNode;
  shortcut?: {
    key: string;
    triggers: number;
  };
  shouldPulseWhenDisabled?: boolean;
} & ComponentProps<"button">;

const PillButton = ({
  icon: Icon,
  children,
  shortcut,
  className,
  shouldPulseWhenDisabled = false,
  ...props
}: PillButtonProps) => {
  return (
    <button
      type="button"
      key={shortcut && `${shortcut.key}-${shortcut.triggers}`}
      className={cn(
        "border-faded text-muted hover:text-foreground hover:border-muted relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-medium transition before:absolute before:inset-x-0 before:-inset-y-2 active:scale-[98%] disabled:pointer-events-none disabled:opacity-50",
        shouldPulseWhenDisabled && "disabled:animate-pulse",
        (shortcut?.triggers ?? 0) > 0 && "animate-flash",
        className
      )}
      {...props}
    >
      {Icon}
      {children}
    </button>
  );
};

export default PillButton;
