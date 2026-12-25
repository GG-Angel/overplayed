import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  type GetAccessStatusQueryResult,
  getGetAccessStatusQueryKey,
  useGetAccessStatus,
  useRequestAccess,
} from "@/api/generated/queue";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import { RedirectErrorModal } from "./AccessNotices";
import AccessRequestForm, { type AccessRequestFormValues } from "./AccessRequestForm";
import AccessResult from "./AccessResult";

const WAITING_REFETCH_INTERVAL_MS = 10 * 1000;

const isWaiting = (access: GetAccessStatusQueryResult | undefined) =>
  access?.status === "confirmation_pending" || access?.status === "in_queue";

const getInitialFormValues = (emailParam: string | null): AccessRequestFormValues => {
  if (emailParam) return { email: emailParam };
  return loadFromStorage(localStorage, storageKeys.accessForm, { email: "" });
};

const AccessRequestSection = () => {
  const searchParams = useSearchParams();
  const [initialFormValues] = useState(() => getInitialFormValues(searchParams.get("email")));
  const [checkedEmail, setCheckedEmail] = useState(initialFormValues.email);

  const queryClient = useQueryClient();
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
    <>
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

      <RedirectErrorModal errorCode={searchParams.get("error")} />
    </>
  );
};

export default AccessRequestSection;
