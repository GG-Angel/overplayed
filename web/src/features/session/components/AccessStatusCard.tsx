import { Check, Clock, Hourglass, Mail, MailX } from "lucide-react";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import Button from "@/components/ui/buttons/Button";
import StatusCard from "@/components/ui/cards/StatusCard";
import SpotifyIcon from "@/components/ui/SpotifyIcon";
import { formatDateTime } from "@/lib/utils";
import useAuth from "../auth/useAuth";

type AccessStatusCardProps = {
  access: GetAccessStatusQueryResult;
  isFreshRequest: boolean;
};

const AccessStatusCard = ({ access, isFreshRequest }: AccessStatusCardProps) => {
  const { user, login } = useAuth();

  switch (access.status) {
    case "confirmation_pending":
      return (
        <StatusCard
          tone="muted"
          icon={Mail}
          title={isFreshRequest ? "Check Your Inbox" : "Verification Pending"}
        >
          <div className="flex flex-col gap-0.5">
            <p className="font-medium">
              {isFreshRequest
                ? "We've sent a verification email to "
                : "A verification email is waiting for "}
              <span className="text-accent">{access.email}</span>
            </p>
            <p>Follow the link in the email to confirm your request.</p>
          </div>
          <p className="text-muted text-sm">Don't see it? Check your spam folder.</p>
        </StatusCard>
      );

    case "confirmation_failed":
      return (
        <StatusCard tone="muted" icon={MailX} title="Request Not Confirmed">
          <p>
            The verification link for <span className="text-accent">{access.email}</span> expired or
            couldn't be sent.
          </p>
          <p className="text-muted text-sm">Send a new request above to get a fresh link.</p>
        </StatusCard>
      );

    case "in_queue":
      return (
        <StatusCard tone="muted" icon={Clock} title="Waiting In Queue">
          <div className="flex flex-col gap-0.5">
            <p className="font-medium">
              {access.email} is <span className="text-success">#{access.position_in_queue}</span> in
              line.
            </p>
            <p className="text-muted">
              {access.estimated_start_time
                ? `Access opens at ${formatDateTime(access.estimated_start_time)}.`
                : "Access opens any moment now."}
            </p>
          </div>
        </StatusCard>
      );

    case "active":
      return (
        <StatusCard tone="positive" icon={Check} title="Account Activated">
          <div className="flex flex-col gap-0.5">
            <p className="font-medium">{access.email} is in!</p>
            <p className="brightness-80">
              Access is available until {formatDateTime(access.estimated_end_time)}.
            </p>
          </div>
          {!user && (
            <Button icon={SpotifyIcon} onClick={login}>
              Log in with Spotify
            </Button>
          )}
        </StatusCard>
      );

    case "access_ended":
      return (
        <StatusCard tone="muted" icon={Hourglass} title="Access Ended">
          <p>
            The last turn for <span className="text-accent">{access.email}</span> is over.
          </p>
          <p className="text-muted text-sm">Send a new request above to get back in line.</p>
        </StatusCard>
      );
  }
};

export default AccessStatusCard;
