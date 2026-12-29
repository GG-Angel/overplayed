import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import z from "zod";
import type { useRequestAccess } from "@/api/generated/queue";
import Button from "@/components/ui/buttons/Button";
import ExternalLink from "@/components/ui/ExternalLink";
import Input from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { saveToStorage, storageKeys } from "@/lib/storage";
import Turnstile, { type TurnstileHandle } from "../auth/Turnstile";
import AccessFormFields from "./AccessFormFields";

const formSchema = z.object({
  email: z.email("Enter a valid email").trim(),
});

export type AccessRequestFormValues = z.infer<typeof formSchema>;

interface AccessRequestFormProps {
  initialValues: AccessRequestFormValues;
  submitLabel: string;
  notice: string | undefined;
  requestAccess: ReturnType<typeof useRequestAccess>;
  onRequested: (email: string) => void;
  onCheckStatus: (email: string) => void;
}

const AccessRequestForm = ({
  initialValues,
  submitLabel,
  notice,
  requestAccess,
  onRequested,
  onCheckStatus,
}: AccessRequestFormProps) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: initialValues,
    mode: "onTouched",
  });
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle | null>(null);

  const clearTurnstileToken = () => setTurnstileToken("");

  const checkStatus = handleSubmit((values) => onCheckStatus(values.email));

  const sendRequest = handleSubmit((values) => {
    if (!turnstileToken) {
      return;
    }

    requestAccess.mutate(
      { data: { ...values, "cf-turnstile-response": turnstileToken } },
      {
        onSuccess: () => {
          saveToStorage(localStorage, storageKeys.accessForm, values);
          saveToStorage(localStorage, storageKeys.hasRequestedAccess, true);
          onRequested(values.email);
        },
        onSettled: () => {
          clearTurnstileToken();
          turnstileRef.current?.reset();
        },
      }
    );
  });

  const buttonLabel = requestAccess.isPending ? "Sending..." : submitLabel;

  return (
    <form onSubmit={sendRequest}>
      <AccessFormFields>
        <Input
          type="email"
          label="Your Spotify email"
          placeholder="you@example.com"
          hint={
            <>
              It has to match your account, or Spotify won't let you in.{" "}
              <ExternalLink href="https://www.spotify.com/account/profile/" className="text-accent">
                Find it here
              </ExternalLink>
            </>
          }
          error={errors.email?.message ?? notice}
          disabled={requestAccess.isPending}
          {...register("email")}
        />

        <Turnstile
          ref={turnstileRef}
          onVerify={setTurnstileToken}
          onExpire={clearTurnstileToken}
          onError={clearTurnstileToken}
        />

        <Button
          icon={requestAccess.isPending ? Spinner : undefined}
          type="submit"
          size="lg"
          disabled={requestAccess.isPending || !turnstileToken}
        >
          {buttonLabel}
        </Button>

        <p className="text-muted text-sm">
          Already asked?{" "}
          <button
            type="button"
            onClick={checkStatus}
            disabled={requestAccess.isPending}
            className="text-foreground cursor-pointer underline underline-offset-4"
          >
            Check your place
          </button>
        </p>
      </AccessFormFields>
    </form>
  );
};

export default AccessRequestForm;
