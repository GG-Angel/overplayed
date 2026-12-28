import { ClockAlert, Hourglass, Lock, Mail, ThumbsUp, TriangleAlert } from "lucide-react";
import { useState } from "react";
import Button from "@/components/ui/buttons/Button";
import ExternalLink from "@/components/ui/ExternalLink";
import Modal, { type ModalProps } from "@/components/ui/Modal";

type NoticeModalProps = Omit<ModalProps, "footer" | "className"> & {
  dismissLabel: string;
};

const NoticeModal = ({ dismissLabel, onClose, children, ...props }: NoticeModalProps) => (
  <Modal
    onClose={onClose}
    footer={
      <Button icon={ThumbsUp} variant="secondary" onClick={onClose}>
        {dismissLabel}
      </Button>
    }
    {...props}
  >
    <div className="flex flex-col gap-3">{children}</div>
  </Modal>
);

export const EmailCollectionModal = ({ onClose }: Pick<ModalProps, "onClose">) => {
  return (
    <NoticeModal
      icon={Mail}
      title="Why we need your email"
      dismissLabel="Understood."
      onClose={onClose}
    >
      <p>
        Spotify only lets a few approved accounts use this app at a time. When your turn comes, we
        add your email to Spotify's allowlist so you can log in.
      </p>
      <p>Use the exact email on your Spotify account — a mismatch means login will fail.</p>
      <p className="text-muted text-sm">
        Your email is used <span className="font-bold">only</span> to grant access.{" "}
        <ExternalLink
          href="https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security"
          className="text-accent"
        >
          Learn more.
        </ExternalLink>
      </p>
    </NoticeModal>
  );
};

// keyed by the ?error= param the server redirects back with
const redirectErrorNotices: Record<string, Omit<NoticeModalProps, "onClose"> | undefined> = {
  no_access: {
    icon: Lock,
    title: "You don't have access yet",
    dismissLabel: "Understood.",
    children: (
      <>
        <p>
          To log in, request access below with your Spotify email. We'll let you in as soon as it's
          your turn.
        </p>
        <p className="text-muted text-sm">
          Already requested? Make sure you're using the exact email on your Spotify account.
        </p>
      </>
    ),
  },
  invalid_token: {
    icon: ClockAlert,
    title: "This verification link has expired",
    dismissLabel: "Got it.",
    children: (
      <p>
        Verification links are only valid for 15 minutes. Please request access again, and we'll
        send you a fresh link.
      </p>
    ),
  },
  rate_limited: {
    icon: Hourglass,
    title: "Too many attempts",
    dismissLabel: "Got it.",
    children: (
      <p>
        You've opened your verification link too many times. Check your status below, or try the
        link again in an hour.
      </p>
    ),
  },
  verification_failed: {
    icon: TriangleAlert,
    title: "Something went wrong on our end",
    dismissLabel: "Got it.",
    children: (
      <p>We couldn't finish confirming your request. Please try your link again in a moment.</p>
    ),
  },
};

export const RedirectErrorModal = ({ errorCode }: { errorCode: string | null }) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const notice = redirectErrorNotices[errorCode ?? ""];

  if (!notice || isDismissed) return null;
  return <NoticeModal {...notice} onClose={() => setIsDismissed(true)} />;
};
