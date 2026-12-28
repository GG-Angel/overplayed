import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const Skeleton = ({ className, ...props }: ComponentProps<"span">) => (
  <span className={cn("block rounded-lg bg-card-border/50 animate-pulse", className)} {...props} />
);

export default Skeleton;
