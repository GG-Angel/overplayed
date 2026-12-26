import { Plus, User } from "lucide-react";
import type { QueueOverviewResponse } from "@/api/generated/model";
import Skeleton from "@/components/ui/Skeleton";
import { cn, formatCount, formatDateTime, pluralize } from "@/lib/utils";

type AvailabilityMeterProps = {
  overview: QueueOverviewResponse | undefined;
};

const AvailabilityMeter = ({ overview }: AvailabilityMeterProps) => {
  if (!overview) {
    return <Skeleton radius="lg" className="w-full max-w-sm self-center h-18" />;
  }

  const { total_slots, filled_slots, open_slots, num_waiting, next_available_time } = overview;
  const slots = Array.from({ length: total_slots }, (_, index) => ({
    number: index + 1,
    isFilled: index < filled_slots,
  }));

  return (
    <>
      <div className="flex justify-center items-center gap-0.5 flex-wrap">
        {slots.map((slot) => (
          <User
            key={slot.number}
            className={cn("size-10", slot.isFilled ? "text-muted" : "text-success")}
          />
        ))}
        {num_waiting > 0 && <Plus className="text-destructive" />}
      </div>
      {open_slots > 0 ? (
        <p className="text-sm">
          There {open_slots === 1 ? "is" : "are"} {open_slots} {pluralize("slot", open_slots)}{" "}
          available — claim your spot!
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm">
            No slots are available. {formatCount(num_waiting)} {pluralize("user", num_waiting)}{" "}
            {num_waiting === 1 ? "is" : "are"} in line.
          </p>
          {next_available_time && (
            <p className="text-xs text-muted">
              Earliest available time: {formatDateTime(next_available_time)}
            </p>
          )}
        </div>
      )}
    </>
  );
};

export default AvailabilityMeter;
