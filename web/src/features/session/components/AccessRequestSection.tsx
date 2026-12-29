import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { QueueOverviewResponse } from "@/api/generated/model";
import {
  type GetAccessStatusQueryError,
  type GetAccessStatusQueryResult,
  getGetAccessStatusQueryKey,
  type RequestAccessMutationError,
  useGetAccessStatus,
  useGetQueueOverview,
  useRequestAccess,
} from "@/api/generated/queue";
import Skeleton from "@/components/ui/Skeleton";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import AccessIntro from "./AccessIntro";
import AccessLayout from "./AccessLayout";
import AccessRequestForm, { type AccessRequestFormValues } from "./AccessRequestForm";
import AccessStatus, { type OngoingAccess } from "./AccessStatus";

const REFETCH_INTERVAL_MS = 10 * 1000;
const REDIRECT_NOTICES: Record<string, string | undefined> = {
  no_access: "That Spotify account doesn't have a spot yet. Make sure you're using its email.",
  invalid_token: "That link has expired. Links only work for 15 minutes.",
  rate_limited: "You've opened that link too many times. Try again in an hour.",
  verification_failed: "Something broke on our end. Try your link again in a moment.",
};

const isWaiting = (access: GetAccessStatusQueryResult | undefined) =>
  access?.status === "confirmation_pending" || access?.status === "in_queue";

const isOngoing = (access: GetAccessStatusQueryResult | undefined): access is OngoingAccess =>
  isWaiting(access) || access?.status === "active";

const getInitialEmail = (emailParam: string | null) =>
  emailParam ??
  loadFromStorage<AccessRequestFormValues>(localStorage, storageKeys.accessForm, { email: "" })
    .email;

const getSubmitLabel = (
  access: GetAccessStatusQueryResult | undefined,
  overview: QueueOverviewResponse | undefined
) => {
  if (access?.status === "access_ended") {
    return "Get back in line";
  }
  if (access?.status === "confirmation_failed") {
    return "Send a new link";
  }
  return overview && overview.open_slots > 0 ? "Claim my spot" : "Get in line";
};

const describeRequestError = ({ info: problem }: RequestAccessMutationError) => {
  const detail = problem && "detail" in problem ? problem.detail : null;
  return typeof detail === "string" ? detail : "Your request didn't go through. Please try again.";
};

const describeStatusError = ({ status }: GetAccessStatusQueryError, email: string) =>
  status === 404
    ? `We don't have a request from ${email} yet.`
    : `We couldn't check on ${email}. Please try again.`;

const AccessRequestSection = () => {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(() => getInitialEmail(searchParams.get("email")));

  const [redirectNotice, setRedirectNotice] = useState(
    () => REDIRECT_NOTICES[searchParams.get("error") ?? ""]
  );

  const queryClient = useQueryClient();
  const requestAccess = useRequestAccess();
  const { data: overview } = useGetQueueOverview({
    query: { refetchInterval: REFETCH_INTERVAL_MS },
  });
  const accessQuery = useGetAccessStatus(email || undefined, {
    query: {
      refetchInterval: ({ state }) => (isWaiting(state.data) ? REFETCH_INTERVAL_MS : false),
    },
  });
  const { data: access, error: statusError } = accessQuery;
  const isLoading: boolean = accessQuery.isLoading;

  const switchEmail = (newEmail: string) => {
    setRedirectNotice(undefined);
    setEmail(newEmail);
  };

  const checkStatus = (newEmail: string) => {
    requestAccess.reset();
    void queryClient.resetQueries({ queryKey: getGetAccessStatusQueryKey(newEmail) });
    switchEmail(newEmail);
  };

  const getNotice = () => {
    if (requestAccess.error) {
      return describeRequestError(requestAccess.error);
    }
    if (redirectNotice) {
      return redirectNotice;
    }
    return statusError ? describeStatusError(statusError, email) : undefined;
  };

  const renderRequest = () => {
    if (isLoading) {
      return (
        <>
          <h1 className="text-muted">Checking your place...</h1>
          <Skeleton className="h-14" />
          <Skeleton className="h-5 w-36" />
        </>
      );
    }

    if (isOngoing(access)) {
      return (
        <AccessStatus
          access={access}
          notice={redirectNotice}
          onChangeEmail={() => switchEmail("")}
        />
      );
    }

    return (
      <>
        <AccessIntro overview={overview} access={access} />
        <AccessRequestForm
          initialValues={{ email }}
          submitLabel={getSubmitLabel(access, overview)}
          notice={getNotice()}
          requestAccess={requestAccess}
          onRequested={switchEmail}
          onCheckStatus={checkStatus}
        />
      </>
    );
  };

  return (
    <AccessLayout overview={overview} access={access}>
      {renderRequest()}
    </AccessLayout>
  );
};

export default AccessRequestSection;
