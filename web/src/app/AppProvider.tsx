"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { type ReactNode, useState } from "react";
import { QUERY_CONFIG } from "@/api/queries";
import SettingsDialog from "@/features/settings/components/SettingsDialog";
import LeaveDialog from "@/features/swipe/components/LeaveDialog";

interface AppProviderProps {
  children: ReactNode;
}

export const AppProvider = ({ children }: AppProviderProps) => {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: QUERY_CONFIG }));

  return (
    <QueryClientProvider client={queryClient}>
      {process.env.NODE_ENV === "development" && <ReactQueryDevtools />}
      {children}
      <LeaveDialog />
      <SettingsDialog />
    </QueryClientProvider>
  );
};
