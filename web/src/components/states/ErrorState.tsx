"use client";

import { Undo2 } from "lucide-react";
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
          icon: Undo2,
          variant: "tertiary",
          onClick: () => router.replace("/"),
        },
      ]}
    />
  );
};

export default ErrorState;
