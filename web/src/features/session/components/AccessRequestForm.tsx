import type { UseMutationResult } from "@tanstack/react-query";
import { CircleQuestionMark, Send } from "lucide-react";
import { type SubmitEventHandler, useRef, useState } from "react";
import z from "zod";
import type {
  RequestAccessMutationError,
  RequestAccessMutationVariables,
} from "@/api/generated/queue";
import Button from "@/components/ui/buttons/Button";
import ExternalLink from "@/components/ui/ExternalLink";
import Input from "@/components/ui/Input";
import { saveToStorage, storageKeys } from "@/lib/storage";
import { useAuthContext } from "../auth/AuthContext";
import Turnstile, { type TurnstileHandle } from "../auth/Turnstile";

const formSchema = z.object({
  email: z.email("Enter a valid email").trim(),
});

export type AccessRequestFormValues = z.infer<typeof formSchema>;

export type RequestAccessMutation = UseMutationResult<
  void,
  RequestAccessMutationError,
  RequestAccessMutationVariables,
  unknown
>;

type AccessRequestFormProps = {
  initialValues: AccessRequestFormValues;
  requestAccess: RequestAccessMutation;
  onRequested: (email: string) => void;
  onCheckStatus: (email: string) => void;
};

const AccessRequestForm = ({
  initialValues,
  requestAccess,
  onRequested,
  onCheckStatus,
}: AccessRequestFormProps) => {
  const { setHasRequestedAccess } = useAuthContext();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<Partial<AccessRequestFormValues>>({});
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  const clearTurnstileToken = () => setTurnstileToken("");

  const validateForm = (): AccessRequestFormValues | null => {
    const result = formSchema.safeParse(values);

    if (!result.success) {
      const messages = result.error.issues.map((issue) => [issue.path[0], issue.message]);
      setErrors(Object.fromEntries(messages));
      return null;
    }

    setErrors({});
    return result.data;
  };

  const handleCheckStatus = () => {
    const validValues = validateForm();
    if (validValues) onCheckStatus(validValues.email);
  };

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = (e) => {
    e.preventDefault();

    const validValues = validateForm();
    if (!validValues || !turnstileToken) return;

    requestAccess.mutate(
      { data: { ...validValues, "cf-turnstile-response": turnstileToken } },
      {
        onSuccess: () => {
          saveToStorage(localStorage, storageKeys.accessForm, validValues);
          setHasRequestedAccess(true);
          onRequested(validValues.email);
        },
        onSettled: () => {
          clearTurnstileToken();
          turnstileRef.current?.reset();
        },
      }
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <div className="flex flex-col flex-1 gap-1.5">
        <Input
          type="email"
          label="Spotify account email"
          placeholder="user@example.com"
          value={values.email}
          error={errors.email}
          disabled={requestAccess.isPending}
          onChange={(e) => setValues({ email: e.target.value })}
          onBlur={validateForm}
        />
        <span className="text-sm text-muted">
          You can find your email{" "}
          <ExternalLink href="https://www.spotify.com/account/profile/" className="text-accent">
            here.
          </ExternalLink>
        </span>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <Button
          icon={CircleQuestionMark}
          className="sm:flex-1"
          variant="secondary"
          size="lg"
          type="button"
          disabled={requestAccess.isPending || !values.email}
          onClick={handleCheckStatus}
        >
          Check Status
        </Button>
        <Button
          icon={Send}
          className="sm:flex-1"
          type="submit"
          size="lg"
          disabled={requestAccess.isPending || !turnstileToken || !values.email}
        >
          Send Request
        </Button>
      </div>

      <Turnstile
        className="mt-2"
        ref={turnstileRef}
        onVerify={setTurnstileToken}
        onExpire={clearTurnstileToken}
        onError={clearTurnstileToken}
      />
    </form>
  );
};

export default AccessRequestForm;
