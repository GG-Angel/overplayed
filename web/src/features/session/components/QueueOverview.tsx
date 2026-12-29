import { cva } from "class-variance-authority";
import { Plus, User } from "lucide-react";
import type { ReactNode } from "react";
import type { QueueOverviewResponse } from "@/api/generated/model";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import Card from "@/components/ui/cards/Card";
import Skeleton from "@/components/ui/Skeleton";
import { cn, formatDateTime } from "@/lib/utils";

const MAX_PLACES_SHOWN = 7;
const SLOT_TILTS = ["-rotate-4", "rotate-2", "-rotate-2", "rotate-3", "-rotate-3"];

type SlotOwner = "Taken" | "Open" | "You";

const slotCardVariants = cva("flex-col gap-2 w-25 sm:w-32 p-2 text-sm font-medium text-center", {
  variants: {
    owner: {
      Taken: "text-muted",
      Open: "text-success border-dashed border-success bg-transparent",
      You: "text-success border-success",
    },
  },
});

const slotPictureVariants = cva("grid place-items-center h-24 sm:h-32 rounded-md", {
  variants: {
    owner: {
      Taken: "bg-faded",
      Open: "bg-transparent",
      You: "bg-success/15",
    },
  },
});

export type QueueOverviewProps = {
  overview: QueueOverviewResponse | undefined;
  access: GetAccessStatusQueryResult | undefined;
};

const countUpTo = (n: number) => Array.from({ length: n }, (_, index) => index + 1);

const getSlotOwner = (slot: number, numFilled: number, isUserActive: boolean): SlotOwner => {
  if (slot > numFilled) return "Open";
  return isUserActive && slot === numFilled ? "You" : "Taken";
};

const getPlacesShown = (lineLength: number, userPlace = 0) => {
  if (lineLength <= MAX_PLACES_SHOWN) return countUpTo(lineLength);
  if (userPlace >= MAX_PLACES_SHOWN) return [...countUpTo(MAX_PLACES_SHOWN - 2), "…", userPlace];
  return [...countUpTo(MAX_PLACES_SHOWN - 1), `+${lineLength - MAX_PLACES_SHOWN + 1}`];
};

const formatPeople = (count: number) =>
  `${count.toLocaleString()} ${count === 1 ? "person" : "people"}`;

const describeQueue = (
  { total_slots, filled_slots, num_waiting, next_available_time }: QueueOverviewResponse,
  access: GetAccessStatusQueryResult | undefined
) => {
  if (access?.status === "in_queue") {
    const numAhead = access.position_in_queue - 1;
    return numAhead === 0 ? "You're next." : `${formatPeople(numAhead)} ahead of you.`;
  }

  const line = num_waiting === 0 ? "No line right now." : `${formatPeople(num_waiting)} in line.`;
  if (access?.status === "active" || access?.status === "confirmation_pending") return line;
  if (next_available_time) {
    return `${line} Join now to start around ${formatDateTime(next_available_time)}.`;
  }
  return `${filled_slots} of ${total_slots} spots taken. ${line}`;
};

const SlotCard = ({ owner, tilt }: { owner: SlotOwner; tilt: string }) => {
  const Icon = owner === "Open" ? Plus : User;

  return (
    <Card padding="none" className={cn(slotCardVariants({ owner }), tilt)}>
      <div className={slotPictureVariants({ owner })}>
        <Icon className="size-10" />
      </div>
      {owner}
    </Card>
  );
};

type QueueOverviewLayoutProps = {
  slots: ReactNode;
  children: ReactNode;
};

const QueueOverviewLayout = ({ slots, children }: QueueOverviewLayoutProps) => (
  <div className="flex flex-col items-center gap-8 w-full max-w-105">
    <div className="flex flex-wrap justify-center gap-x-3 gap-y-4">{slots}</div>
    {children}
  </div>
);

const QueueOverviewSkeleton = () => (
  <QueueOverviewLayout
    slots={SLOT_TILTS.map((tilt) => (
      <Skeleton key={tilt} className={cn("w-25 sm:w-32 h-36 sm:h-44", tilt)} />
    ))}
  >
    <Skeleton className="w-75 h-9" />
    <Skeleton className="w-64 h-12" />
  </QueueOverviewLayout>
);

const QueueOverview = ({ overview, access }: QueueOverviewProps) => {
  if (!overview) return <QueueOverviewSkeleton />;

  const userPlace = access?.status === "in_queue" ? access.position_in_queue : undefined;
  const lineLength = Math.max(overview.num_waiting, userPlace ?? 0);

  return (
    <QueueOverviewLayout
      slots={countUpTo(overview.total_slots).map((slot) => (
        <SlotCard
          key={slot}
          owner={getSlotOwner(slot, overview.filled_slots, access?.status === "active")}
          tilt={SLOT_TILTS[(slot - 1) % SLOT_TILTS.length]}
        />
      ))}
    >
      {lineLength > 0 && (
        <div aria-hidden className="flex flex-wrap justify-center gap-2 text-sm font-medium">
          {getPlacesShown(lineLength, userPlace).map((place) => (
            <span
              key={place}
              className={cn(
                "grid place-items-center min-w-9 h-9 px-1.5 rounded-full border-2 border-border bg-card text-muted",
                place === userPlace && "border-success text-success"
              )}
            >
              {place}
            </span>
          ))}
        </div>
      )}
      <p className="text-center text-balance text-muted">{describeQueue(overview, access)}</p>
    </QueueOverviewLayout>
  );
};

export default QueueOverview;
