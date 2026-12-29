import { Hourglass } from "lucide-react";
import useAccessCountdown from "../hooks/useAccessCountdown";

const AccessPill = () => {
  const { access, timeLeft, isEndingSoon, isExpired } = useAccessCountdown();

  // stay out of the way until the access window is nearly up
  if (access?.status !== "active" || !isEndingSoon) {
    return null;
  }

  const label = isExpired ? "Expired" : timeLeft;

  return (
    <div
      className="border-destructive/50 text-destructive flex shrink-0 items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-medium"
      title={isExpired ? "Your access has expired" : `${timeLeft} of access left`}
    >
      <Hourglass className="size-3.5 shrink-0" />
      {label}
    </div>
  );
};

export default AccessPill;
