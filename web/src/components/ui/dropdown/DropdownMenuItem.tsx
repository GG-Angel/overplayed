import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const dropdownMenuItemClassName =
  "flex items-center py-1.5 px-3 gap-2 text-sm text-card-foreground rounded-sm overflow-hidden";

export type DropdownMenuItemProps = ComponentProps<"div">;

const DropdownMenuItem = ({ className, children, ...props }: DropdownMenuItemProps) => {
  return (
    <div className={cn(dropdownMenuItemClassName, className)} {...props}>
      {children}
    </div>
  );
};

export default DropdownMenuItem;
