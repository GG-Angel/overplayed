import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import type { IconComponent } from "@/types/icon";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-semibold whitespace-nowrap transition active:scale-[98%] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-primary/15 text-primary hover:bg-primary/25",
        tertiary: "bg-faded text-card-foreground hover:bg-faded/75",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4",
        lg: "h-10 px-6",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

const iconVariants = cva("shrink-0", {
  variants: {
    size: {
      sm: "size-3.5",
      md: "size-4",
      lg: "size-4.5",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

export type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    icon?: IconComponent;
  };

const Button = ({ className, variant, size, icon: Icon, children, ...props }: ButtonProps) => (
  <button type="button" className={cn(buttonVariants({ variant, size }), className)} {...props}>
    {Icon ? <Icon className={iconVariants({ size })} /> : null}
    <span>{children}</span>
  </button>
);

export default Button;
