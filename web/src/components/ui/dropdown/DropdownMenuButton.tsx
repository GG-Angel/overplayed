import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { dropdownMenuItemClassName } from "./DropdownMenuItem";

const DropdownMenuButton = ({ className, children, ...props }: ComponentProps<"button">) => {
  return (
    <button
      type="button"
      className={cn(
        dropdownMenuItemClassName,
        "cursor-pointer transition-colors hover:bg-faded/50 focus-visible:-outline-offset-2 [&>svg]:size-4 [&>svg]:shrink-0",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export default DropdownMenuButton;
