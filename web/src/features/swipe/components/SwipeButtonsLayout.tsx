import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SwipeButtonsLayoutProps {
  left: ReactNode;
  right: ReactNode;
  splitInLandscape?: boolean;
}

const SwipeButtonsLayout = ({ left, right, splitInLandscape = false }: SwipeButtonsLayoutProps) => (
  <div className={cn("flex items-end gap-3", splitInLandscape && "phone-landscape:contents")}>
    <div
      className={cn(
        "flex items-end gap-3",
        splitInLandscape &&
          "phone-landscape:col-start-1 phone-landscape:row-start-2 phone-landscape:flex-col phone-landscape:items-center"
      )}
    >
      {left}
    </div>
    <div
      className={cn(
        "flex items-end gap-3",
        splitInLandscape &&
          "phone-landscape:col-start-3 phone-landscape:row-start-2 phone-landscape:flex-col-reverse phone-landscape:items-center"
      )}
    >
      {right}
    </div>
  </div>
);

export default SwipeButtonsLayout;
