"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { type ReactNode, useState } from "react";
import { QUERY_CONFIG } from "@/api/queries";
import AuthProvider from "@/features/session/auth/AuthProvider";
import UnsavedCutsProvider from "@/features/swipe/provider/UnsavedCutsProvider";

type AppProviderProps = {
  children: ReactNode;
};

export const AppProvider = ({ children }: AppProviderProps) => {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: QUERY_CONFIG }));

  return (
    <QueryClientProvider client={queryClient}>
      {process.env.NODE_ENV === "development" && <ReactQueryDevtools />}
      <AuthProvider>
        <UnsavedCutsProvider>{children}</UnsavedCutsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};
