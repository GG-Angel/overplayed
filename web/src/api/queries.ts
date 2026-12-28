import type { DefaultOptions } from "@tanstack/react-query";

export const QUERY_CONFIG = {
  queries: {
    refetchOnWindowFocus: false,
    retry: false,
  },
} satisfies DefaultOptions;
