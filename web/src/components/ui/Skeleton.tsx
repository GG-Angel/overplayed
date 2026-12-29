import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const Skeleton = ({ className, ...props }: ComponentProps<"span">) => (
  <span className={cn("bg-card-border/50 block animate-pulse rounded-lg", className)} {...props} />
);

export default Skeleton;
