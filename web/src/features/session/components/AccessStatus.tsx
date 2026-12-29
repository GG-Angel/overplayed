import type { ReactNode } from "react";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import Button from "@/components/ui/buttons/Button";
import SpotifyIcon from "@/components/ui/SpotifyIcon";
import { formatDateTime } from "@/lib/utils";
import useAuth from "../auth/useAuth";

type SettledStatus = "confirmation_failed" | "access_ended";

export type OngoingAccess = Exclude<GetAccessStatusQueryResult, { status: SettledStatus }>;

interface AccessStatusProps {
  access: OngoingAccess;
  notice?: string;
  onChangeEmail: () => void;
}

const Email = ({ children }: { children: string }) => (
  <span className="text-foreground wrap-anywhere">{children}</span>
);

const Time = ({ iso }: { iso: string }) => (
  <span className="text-foreground">{formatDateTime(iso)}</span>
);

const Message = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <>
    <h1 className="text-balance">{title}</h1>
    <p className="text-muted text-lg">{children}</p>
  </>
);

const StatusMessage = ({ access, notice }: Omit<AccessStatusProps, "onChangeEmail">) => {
  const { user, login } = useAuth();

  switch (access.status) {
    case "confirmation_pending":
      return (
        <>
          <Message title="Check your inbox.">
            We sent a verification link to <Email>{access.email}</Email>.
          </Message>
          {notice ? <p className="text-destructive text-sm">{notice}</p> : null}
          <p className="text-muted text-sm">Nothing there? Try your spam folder.</p>
        </>
      );

    case "in_queue":
      return (
        <Message
          title={
            <>
              You're <span className="text-primary">#{access.position_in_queue}</span> in line.
            </>
          }
        >
          {access.estimated_start_time ? (
            <>
              Your turn should start around <Time iso={access.estimated_start_time} />.
            </>
          ) : (
            "Your turn should start any moment now."
          )}{" "}
          We'll email <Email>{access.email}</Email>, so you can close this page.
        </Message>
      );

    case "active":
      return (
        <>
          <Message
            title={
              <>
                You're in. <span className="text-muted block">Go cut something.</span>
              </>
            }
          >
            Your spot is yours until <Time iso={access.estimated_end_time} />. It only works with
            the Spotify account for <Email>{access.email}</Email>.
          </Message>
          {!user && (
            <Button icon={SpotifyIcon} size="lg" className="self-start" onClick={login}>
              Log in with Spotify
            </Button>
          )}
        </>
      );
  }
};

const AccessStatus = ({ access, notice, onChangeEmail }: AccessStatusProps) => (
  <div className="flex flex-col gap-6">
    <StatusMessage access={access} notice={notice} />
    <button
      type="button"
      onClick={onChangeEmail}
      className="text-muted hover:text-foreground cursor-pointer self-start text-sm underline underline-offset-4"
    >
      Use a different email
    </button>
  </div>
);

export default AccessStatus;
