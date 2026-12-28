"use client";

import { Home } from "lucide-react";
import { useRouter } from "next/navigation";
import { KAOMOJIS } from "@/lib/constants";
import MessageState from "./MessageState";

type ErrorStateProps = {
  message?: string;
};

const ErrorState = ({ message = "Unexpected error!" }: ErrorStateProps) => {
  const router = useRouter();

  return (
    <MessageState
      kaomoji={KAOMOJIS.stressed}
      tone="negative"
      title={message}
      actions={[
        {
          label: "Return Home",
          icon: Home,
          variant: "tertiary",
          onClick: () => router.replace("/"),
        },
      ]}
    />
  );
};

export default ErrorState;
