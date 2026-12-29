import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { vi } from "vitest";
import { QUERY_CONFIG } from "@/api/queries";

type ApiRoutes = Record<string, () => Response | Promise<Response>>;

export const stubApi = (routes: ApiRoutes) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const respond = routes[String(input)];
    return respond ? await respond() : new Response(null, { status: 404 });
  });

export const createQueryWrapper = () => {
  const queryClient = new QueryClient({ defaultOptions: QUERY_CONFIG });

  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};
