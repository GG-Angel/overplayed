import { defineConfig, devices } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:4174";
const BUILD_DIR = "node_modules/.e2e-dist";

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
    command: `vite build --outDir ${BUILD_DIR} && vite preview --outDir ${BUILD_DIR} --host 127.0.0.1 --port 4174 --strictPort`,
    url: BASE_URL,
    env: { VITE_APP_CLOUDFLARE_SITE_KEY: "test-site-key" },
  },
});
