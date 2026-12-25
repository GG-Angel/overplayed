import { defineConfig, devices } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:4174";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: {
    command: [
      "next build",
      "cp -r public .next/standalone",
      "cp -r .next/static .next/standalone/.next",
      "node .next/standalone/server.js",
    ].join(" && "),
    url: BASE_URL,
    env: {
      HOSTNAME: "127.0.0.1",
      PORT: "4174",
      NEXT_PUBLIC_CLOUDFLARE_SITE_KEY: "test-site-key",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
