import { cn } from "@/lib/utils";

interface DividerProps {
  className?: string;
}

const Divider = ({ className, ...props }: DividerProps) => (
  <hr className={cn("bg-border h-px w-full border-0", className)} {...props} />
);

export default Divider;
