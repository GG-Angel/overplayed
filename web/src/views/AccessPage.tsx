import { useQueryClient } from "@tanstack/react-query";
import { Info, Key } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  type GetAccessStatusQueryResult,
  getGetAccessStatusQueryKey,
  useGetAccessStatus,
  useGetQueueOverview,
  useRequestAccess,
} from "@/api/generated/queue";
import Page from "@/components/layout/Page";
import Divider from "@/components/ui/Divider";
import {
  EmailCollectionModal,
  RedirectErrorModal,
} from "@/features/session/components/AccessNotices";
import AccessRequestForm, {
  type AccessRequestFormValues,
} from "@/features/session/components/AccessRequestForm";
import AccessResult from "@/features/session/components/AccessResult";
import AvailabilityMeter from "@/features/session/components/AvailabilityMeter";
import { loadFromStorage, storageKeys } from "@/lib/storage";

const WAITING_REFETCH_INTERVAL_MS = 10 * 1000;

const isWaiting = (access: GetAccessStatusQueryResult | undefined) =>
  access?.status === "confirmation_pending" || access?.status === "in_queue";

const getInitialFormValues = (emailParam: string | null): AccessRequestFormValues => {
  if (emailParam) return { email: emailParam };
  return loadFromStorage(localStorage, storageKeys.accessForm, { email: "" });
};

const AccessPage = () => {
  const [searchParams] = useSearchParams();
  const [initialFormValues] = useState(() => getInitialFormValues(searchParams.get("email")));
  const [checkedEmail, setCheckedEmail] = useState(initialFormValues.email);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);

  const queryClient = useQueryClient();
  const { data: queueOverview } = useGetQueueOverview();
  const requestAccess = useRequestAccess();
  const accessStatus = useGetAccessStatus(checkedEmail || undefined, {
    query: {
      refetchInterval: ({ state }) => (isWaiting(state.data) ? WAITING_REFETCH_INTERVAL_MS : false),
    },
  });

  const handleCheckStatus = (email: string) => {
    requestAccess.reset();
    queryClient.resetQueries({ queryKey: getGetAccessStatusQueryKey(email) });
    setCheckedEmail(email);
  };

  return (
    <Page width="xl" className="pt-2 pb-8">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <h1>Request Access</h1>
          <Key className="text-accent shrink-0 size-6 sm:size-8 md:size-10" />
        </div>
        <p>
          Spotify limits how many users this app can serve at once, so access is granted in turns,
          24 hours at a time.
        </p>
        <p>Join the waitlist and we'll let you in as soon as a spot frees up!</p>
        <button
          type="button"
          onClick={() => setIsEmailModalOpen(true)}
          className="text-muted text-sm w-fit text-left flex items-center gap-1.5 cursor-pointer hover:underline"
        >
          <Info className="size-3.5" /> Why do you need my email?
        </button>
      </div>

      <Divider />

      <div className="flex flex-col gap-3 text-center">
        <h2>Availability</h2>
        <AvailabilityMeter overview={queueOverview} />
      </div>

      <Divider />

      <AccessRequestForm
        initialValues={initialFormValues}
        requestAccess={requestAccess}
        onRequested={setCheckedEmail}
        onCheckStatus={handleCheckStatus}
      />

      <AccessResult
        email={checkedEmail}
        requestAccess={requestAccess}
        accessStatus={accessStatus}
      />

      {isEmailModalOpen && <EmailCollectionModal onClose={() => setIsEmailModalOpen(false)} />}
      <RedirectErrorModal errorCode={searchParams.get("error")} />
    </Page>
  );
};

export default AccessPage;
