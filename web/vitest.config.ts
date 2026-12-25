import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: "client",
          environment: "jsdom",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/server/**"],
          setupFiles: "./src/test/setup.ts",
        },
      },
      {
        extends: true,
        test: {
          name: "server",
          environment: "node",
          include: ["src/server/**/*.test.ts"],
          globalSetup: "./src/server/test/postgres.ts",
          fileParallelism: false,
          env: {
            APP_FRONTEND_URL: "http://127.0.0.1:5173",
            BETTER_AUTH_SECRET: "MDEyMzQ1Njc4OWFiY2RlZmdoaWprbG1ub3BxcnN0dXY=",
            SPOTIFY_CLIENT_ID: "client-id",
            SPOTIFY_CLIENT_SECRET: "client-secret",
          },
        },
      },
    ],
  },
});
