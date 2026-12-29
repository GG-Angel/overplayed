import type { Dispatch, ReactNode, SetStateAction } from "react";
import useClickOutside from "@/hooks/useClickOutside";
import { cn } from "@/lib/utils";

type DropdownProps = {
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
}: DropdownProps) => {
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false), open);

  return (
    <div ref={ref} className={cn("relative inline-block", className)}>
      {trigger}
      {open && (
        <div
          className="absolute top-[calc(100%+8px)] z-50 transition-opacity duration-100 starting:opacity-0"
          style={{ [align]: 0 }}
        >
          {children}
        </div>
      )}
    </div>
  );
};

export default Dropdown;
