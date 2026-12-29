import { Hourglass } from "lucide-react";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import DropdownMenuItem from "@/components/ui/dropdown/DropdownMenuItem";
import { cn } from "@/lib/utils";
import useAccessCountdown from "../hooks/useAccessCountdown";

const describeAccess = (
  access: GetAccessStatusQueryResult,
  timeLeft: string | null,
  isExpired: boolean
) => {
  switch (access.status) {
    case "active":
      return isExpired ? "Access expired" : `Access · ${timeLeft} left`;
    case "in_queue":
      return `#${access.position_in_queue} in line`;
    case "confirmation_pending":
      return "Awaiting confirmation";
    case "confirmation_failed":
      return "Confirmation failed";
    case "access_ended":
      return "Access expired";
  }
};

const DropdownAccessStatusItem = () => {
  const { access, isLoading, timeLeft, isEndingSoon, isExpired } = useAccessCountdown();

  if (isLoading || !access) {
    return null;
  }

  return (
    <DropdownMenuItem className="text-muted text-xs">
      <Hourglass className={cn("size-3.5 shrink-0", isEndingSoon && "text-destructive")} />
      <span className={cn("truncate", isEndingSoon && "text-destructive font-medium")}>
        {describeAccess(access, timeLeft, isExpired)}
      </span>
    </DropdownMenuItem>
  );
};

export default DropdownAccessStatusItem;
