import type { UseQueryResult } from "@tanstack/react-query";
import { CircleQuestionMark } from "lucide-react";
import type {
  GetAccessStatusQueryError,
  GetAccessStatusQueryResult,
  RequestAccessMutationError,
} from "@/api/generated/queue";
import Card from "@/components/ui/cards/Card";
import StatusCard from "@/components/ui/cards/StatusCard";
import Divider from "@/components/ui/Divider";
import { Spinner } from "@/components/ui/Spinner";
import type { RequestAccessMutation } from "./AccessRequestForm";
import AccessStatusCard from "./AccessStatusCard";

type AccessResultProps = {
  email: string;
  requestAccess: RequestAccessMutation;
  accessStatus: UseQueryResult<GetAccessStatusQueryResult, GetAccessStatusQueryError>;
};

const PendingNotice = ({ message }: { message: string }) => (
  <div className="flex flex-col items-center gap-2 text-muted">
    <Spinner />
    <p className="text-sm">{message}</p>
  </div>
);

const ErrorNotice = ({ message }: { message: string }) => (
  <Card tone="negative" padding="lg" radius="lg" className="flex flex-col gap-2 py-4">
    {message}
  </Card>
);

const NoRequestCard = ({ email }: { email: string }) => (
  <StatusCard tone="muted" icon={CircleQuestionMark} title="No Request Found">
    <p>
      We have no record of a request for <span className="text-accent">{email}</span>.
    </p>
    <p className="text-muted text-sm">
      Send a request above and we'll email you a link to confirm it.
    </p>
  </StatusCard>
);

const getErrorDetail = ({ info: problem }: RequestAccessMutationError): string | null => {
  const detail = problem && "detail" in problem ? problem.detail : null;
  return typeof detail === "string" ? detail : null;
};

const renderResult = ({ email, requestAccess, accessStatus }: AccessResultProps) => {
  const { data: access, error: statusError, isFetching } = accessStatus;

  if (requestAccess.isPending) return <PendingNotice message="Sending your request..." />;
  if (isFetching && !access) return <PendingNotice message="Checking your status..." />;

  if (requestAccess.isError) {
    const requestedEmail = requestAccess.variables.data.email;
    const fallback = `Failed to send your request for ${requestedEmail}. Please try again.`;
    return <ErrorNotice message={getErrorDetail(requestAccess.error) ?? fallback} />;
  }

  if (statusError?.status === 404) return <NoRequestCard email={email} />;
  if (access) return <AccessStatusCard access={access} isFreshRequest={requestAccess.isSuccess} />;
  if (statusError) return <ErrorNotice message={`Failed to load the status for ${email}.`} />;

  return null;
};

const AccessResult = (props: AccessResultProps) => {
  const result = renderResult(props);
  if (!result) return null;

  return (
    <>
      <Divider />
      {result}
    </>
  );
};

export default AccessResult;
