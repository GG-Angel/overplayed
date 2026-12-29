import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type KbdProps = ComponentProps<"kbd">;

const Kbd = ({ className, children, ...props }: KbdProps) => {
  return (
    <kbd
      className={cn(
        "border-faded bg-faded/30 text-card-foreground inline-flex min-w-6 items-center justify-center rounded-md border-2 px-1.5 py-0.5 font-sans text-xs font-medium",
        className
      )}
      {...props}
    >
      {children}
    </kbd>
  );
};

export default Kbd;
