import type { ReactNode } from "react";
import type { QueueOverviewResponse } from "@/api/generated/model";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import Skeleton from "@/components/ui/Skeleton";

interface AccessIntroProps {
  overview: QueueOverviewResponse | undefined;
  access: GetAccessStatusQueryResult | undefined;
}

const Muted = ({ children }: { children: ReactNode }) => (
  <span className="text-muted block">{children}</span>
);

const Title = ({ overview, access }: AccessIntroProps) => {
  if (access?.status === "access_ended") {
    return (
      <>
        Time's up. <Muted>Go again?</Muted>
      </>
    );
  }
  if (access?.status === "confirmation_failed") {
    return (
      <>
        Your link didn't work. <Muted>Get a new one.</Muted>
      </>
    );
  }
  if (!overview) {
    return (
      <>
        <span className="sr-only">Request access.</span>
        <Skeleton className="h-18 max-w-sm sm:h-20 md:h-24" />
      </>
    );
  }
  if (overview.open_slots === 0) {
    return (
      <>
        It's a full house. <Muted>Get in line.</Muted>
      </>
    );
  }
  return (
    <>
      {overview.open_slots === 1
        ? "There's a spot open."
        : `There are ${overview.open_slots} spots open.`}{" "}
      <span className="text-primary block">
        {overview.open_slots === 1 ? "Take it." : "Take one."}
      </span>
    </>
  );
};

const AccessIntro = ({ overview, access }: AccessIntroProps) => (
  <>
    <h1 className="text-balance">
      <Title overview={overview} access={access} />
    </h1>
    <p className="text-muted text-lg">
      Spotify only lets in {overview?.total_slots ?? "a few"} people at a time, so we take turns.
      Yours lasts 24 hours.
    </p>
  </>
);

export default AccessIntro;
