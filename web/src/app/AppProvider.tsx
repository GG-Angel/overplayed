/// <reference types="vite-plugin-svgr/client" />

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { type ReactNode, useState } from "react";
import { QUERY_CONFIG } from "@/api/queries";
import AuthProvider from "@/features/session/auth/AuthProvider";

type AppProviderProps = {
  children?: ReactNode;
};

export const AppProvider = ({ children }: AppProviderProps) => {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: QUERY_CONFIG }));

  return (
    <QueryClientProvider client={queryClient}>
      {import.meta.env.DEV && <ReactQueryDevtools />}
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
};
