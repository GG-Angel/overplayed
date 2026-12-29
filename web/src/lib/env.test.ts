import { expect, test, vi } from "vitest";

test("names the missing variable", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLOUDFLARE_SITE_KEY", undefined);

  await expect(import("./env")).rejects.toThrow("CLOUDFLARE_SITE_KEY");
});
