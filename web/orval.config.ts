import { defineConfig } from "orval";

export default defineConfig({
  api: {
    input: { target: "./openapi.json" },
    output: {
      mode: "tags",
      target: "./src/api/generated",
      schemas: "./src/api/generated/model",
      client: "react-query",
      httpClient: "fetch",
      clean: true,
      allParamsOptional: true,
      urlEncodeParameters: true,
      override: {
        fetch: {
          includeHttpResponseReturnType: false,
          forceSuccessResponse: true,
          runtimeImplementationStyle: "shared",
        },
        query: {
          shouldSplitQueryKey: true,
          useSkipToken: true,
          mutationInvalidates: [
            {
              onMutations: ["submitSwipes"],
              invalidates: ["getUserSwipeStats", "getGlobalSwipeStats", "getSwipeLeaderboard"],
            },
            {
              onMutations: ["requestAccess"],
              invalidates: ["getQueueOverview", "getAccessStatus"],
            },
          ],
        },
      },
    },
  },
});
