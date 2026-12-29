import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { dropdownMenuItemClassName } from "./DropdownMenuItem";

const buttonVariants = cva(
  [
    dropdownMenuItemClassName,
    "cursor-pointer transition-colors hover:bg-faded/50 focus-visible:-outline-offset-2 [&>svg]:size-4 [&>svg]:shrink-0",
  ],
  {
    variants: {
      tone: {
        default: "",
        active: "text-primary",
        destructive: "text-destructive",
      },
    },
    defaultVariants: { tone: "default" },
  }
);

type DropdownMenuButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

const DropdownMenuButton = ({ tone, className, children, ...props }: DropdownMenuButtonProps) => {
  return (
    <button type="button" className={cn(buttonVariants({ tone }), className)} {...props}>
      {children}
    </button>
  );
};

export default DropdownMenuButton;
