"use client";

import { Home, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { KAOMOJIS } from "@/lib/constants";
import MessageState from "./MessageState";

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

const ErrorState = ({ message = "Unexpected error!", onRetry }: ErrorStateProps) => {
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
        onRetry && { label: "Try Again", icon: RotateCcw, onClick: onRetry },
      ]}
    />
  );
};

export default ErrorState;
