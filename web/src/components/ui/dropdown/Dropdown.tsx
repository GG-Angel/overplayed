import { cva, type VariantProps } from "class-variance-authority";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import useClickOutside from "@/hooks/useClickOutside";
import { cn } from "@/lib/utils";

const menuVariants = cva(
  "absolute top-full z-50 transition-opacity duration-100 starting:opacity-0",
  {
    variants: { offset: { sm: "mt-2", md: "mt-4" } },
    defaultVariants: { offset: "sm" },
  }
);

type DropdownProps = VariantProps<typeof menuVariants> & {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  trigger: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
};

const Dropdown = ({
  open,
  setOpen,
  trigger,
  children,
  className,
  align = "left",
  offset,
}: DropdownProps) => {
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false), open);

  return (
    <div ref={ref} className={cn("relative inline-block", className)}>
      {trigger}
      {open ? (
        <div className={menuVariants({ offset })} style={{ [align]: 0 }}>
          {children}
        </div>
      ) : null}
    </div>
  );
};

export default Dropdown;
