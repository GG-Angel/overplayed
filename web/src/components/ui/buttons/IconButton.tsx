import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center rounded-full border-2 transition active:scale-95 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
  {
    variants: {
      size: { xs: "p-2.5", sm: "p-4", md: "p-4.5" },
      variant: {
        neutral: "text-foreground border-faded hover:border-muted hover:bg-muted/10",
        ghost: "text-muted hover:text-foreground hover:bg-muted/10 border-transparent",
        green: "text-primary border-primary/50 hover:border-primary hover:bg-primary/15",
        red: "text-destructive border-destructive/50 hover:border-destructive hover:bg-destructive/15",
        yellow: "border-amber-400/50 text-amber-400 hover:border-amber-400 hover:bg-amber-400/15",
        blue: "border-sky-400/50 text-sky-400 hover:border-sky-400 hover:bg-sky-400/15",
      },
    },
    defaultVariants: { size: "md", variant: "neutral" },
  }
);

const iconVariants = cva("shrink-0", {
  variants: {
    size: {
      xs: "size-4",
      sm: "size-5",
      md: "size-7",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

export type IconButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    icon: LucideIcon;
    iconSize?: VariantProps<typeof iconVariants>["size"];
    filled?: boolean;
  };

const IconButton = ({
  icon: Icon,
  size,
  iconSize = size,
  variant,
  filled = false,
  className,
  ...props
}: IconButtonProps) => {
  return (
    <button type="button" className={cn(buttonVariants({ size, variant }), className)} {...props}>
      <Icon className={iconVariants({ size: iconSize })} fill={filled ? "currentColor" : "none"} />
    </button>
  );
};

export default IconButton;
