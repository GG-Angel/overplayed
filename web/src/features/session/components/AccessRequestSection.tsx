import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  type GetAccessStatusQueryError,
  type GetAccessStatusQueryResult,
  getGetAccessStatusQueryKey,
  type RequestAccessMutationError,
  useGetAccessStatus,
  useGetQueueOverview,
  useRequestAccess,
} from "@/api/generated/queue";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import AccessIntro from "./AccessIntro";
import { RedirectErrorModal } from "./AccessNotices";
import AccessRequestForm, { type AccessRequestFormValues } from "./AccessRequestForm";
import AccessStatus, { type OngoingAccess } from "./AccessStatus";
import QueueOverview from "./QueueOverview";

const REFETCH_INTERVAL_MS = 10 * 1000;

const isWaiting = (access: GetAccessStatusQueryResult | undefined) =>
  access?.status === "confirmation_pending" || access?.status === "in_queue";

const isOngoing = (access: GetAccessStatusQueryResult | undefined): access is OngoingAccess =>
  isWaiting(access) || access?.status === "active";

const getInitialEmail = (emailParam: string | null) =>
  emailParam ??
  loadFromStorage<AccessRequestFormValues>(localStorage, storageKeys.accessForm, { email: "" })
    .email;

const getSubmitLabel = (access: GetAccessStatusQueryResult | undefined, numOpenSlots: number) => {
  if (access?.status === "access_ended") return "Get back in line";
  if (access?.status === "confirmation_failed") return "Send a new link";
  return numOpenSlots > 0 ? "Claim my spot" : "Get in line";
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

  const queryClient = useQueryClient();
  const requestAccess = useRequestAccess();
  const { data: overview } = useGetQueueOverview({
    query: { refetchInterval: REFETCH_INTERVAL_MS },
  });
  const {
    data: access,
    error: statusError,
    isLoading,
  } = useGetAccessStatus(email || undefined, {
    query: {
      refetchInterval: ({ state }) => (isWaiting(state.data) ? REFETCH_INTERVAL_MS : false),
    },
  });

  const checkStatus = (newEmail: string) => {
    requestAccess.reset();
    queryClient.resetQueries({ queryKey: getGetAccessStatusQueryKey(newEmail) });
    setEmail(newEmail);
  };

  const getNotice = () => {
    if (requestAccess.error) return describeRequestError(requestAccess.error);
    return statusError && describeStatusError(statusError, email);
  };

  const renderRequest = () => {
    if (isLoading) {
      return <h1 className="text-muted">Checking your place...</h1>;
    }

    if (isOngoing(access)) {
      return <AccessStatus access={access} onChangeEmail={() => setEmail("")} />;
    }

    return (
      <>
        <AccessIntro overview={overview} access={access} />
        <AccessRequestForm
          initialValues={{ email }}
          submitLabel={getSubmitLabel(access, overview?.open_slots ?? 0)}
          notice={getNotice()}
          requestAccess={requestAccess}
          onRequested={setEmail}
          onCheckStatus={checkStatus}
        />
      </>
    );
  };

  return (
    <>
      <section className="flex flex-col gap-6 w-full max-w-lg">{renderRequest()}</section>
      <QueueOverview overview={overview} access={access} />
      <RedirectErrorModal errorCode={searchParams.get("error")} />
    </>
  );
};

export default AccessRequestSection;
