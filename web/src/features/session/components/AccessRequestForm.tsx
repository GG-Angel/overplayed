import { zodResolver } from "@hookform/resolvers/zod";
import type { UseMutationResult } from "@tanstack/react-query";
import { CircleQuestionMark, Send } from "lucide-react";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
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
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: initialValues,
    mode: "onTouched",
  });
  const email = useWatch({ control, name: "email" });
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  const clearTurnstileToken = () => setTurnstileToken("");

  const checkStatus = handleSubmit((values) => onCheckStatus(values.email));

  const sendRequest = handleSubmit((values) => {
    if (!turnstileToken) return;

    requestAccess.mutate(
      { data: { ...values, "cf-turnstile-response": turnstileToken } },
      {
        onSuccess: () => {
          saveToStorage(localStorage, storageKeys.accessForm, values);
          setHasRequestedAccess(true);
          onRequested(values.email);
        },
        onSettled: () => {
          clearTurnstileToken();
          turnstileRef.current?.reset();
        },
      }
    );
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={sendRequest}>
      <div className="flex flex-col flex-1 gap-1.5">
        <Input
          type="email"
          label="Spotify account email"
          placeholder="user@example.com"
          error={errors.email?.message}
          disabled={requestAccess.isPending}
          {...register("email")}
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
          disabled={requestAccess.isPending || !email}
          onClick={checkStatus}
        >
          Check Status
        </Button>
        <Button
          icon={Send}
          className="sm:flex-1"
          type="submit"
          size="lg"
          disabled={requestAccess.isPending || !turnstileToken || !email}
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
