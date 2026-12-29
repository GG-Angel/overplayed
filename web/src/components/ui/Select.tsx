import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <div className={cn("relative shrink-0", className)}>
    <select
      className="border-faded bg-background hover:border-muted h-10 w-full cursor-pointer appearance-none rounded-md border-2 pr-9 pl-3 text-sm scheme-dark transition-colors"
      {...props}
    />
    <ChevronDown className="text-muted pointer-events-none absolute inset-y-0 right-3 my-auto size-4" />
  </div>
);

export default Select;
