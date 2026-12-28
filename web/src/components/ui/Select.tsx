import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <div className={cn("relative shrink-0", className)}>
    <select
      className="w-full appearance-none scheme-dark cursor-pointer rounded-md border-2 border-faded bg-background h-10 pr-9 pl-3 text-sm transition-colors hover:border-muted"
      {...props}
    />
    <ChevronDown className="pointer-events-none absolute inset-y-0 right-3 my-auto size-4 text-muted" />
  </div>
);

export default Select;
