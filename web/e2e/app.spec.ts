import { storageKeys } from "../src/lib/storage";
import { expect, recordSignIns, test } from "./fixtures";

const SITE_URL = "https://overplayed.gaelangel.com/";
const DESCRIPTION =
  "Tinder for your Spotify playlists. Swipe right to keep, left to cut. Clean up years of saved songs in minutes.";
const PREBUILT_PAGES = [
  { path: "/", heading: "Your playlist is bloated." },
  { path: "/access", heading: "Request Access" },
];

test("a deep link opens its page", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", () => {});

  await page.goto("/statistics");

  await expect(page.getByText("Redirecting to login...")).toBeVisible();
});

for (const path of ["/nope/nothing", "/playlists/playlist/nope"]) {
  test(`${path} is not found`, async ({ page }) => {
    const signIns = recordSignIns(page);

    const response = await page.goto(path);

    expect(response?.status()).toBe(404);
    await expect(page.getByText("Page not found")).toBeVisible();
    await expect(page.getByRole("link", { name: "Overplayed" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
    expect(signIns).toEqual([]);
  });
}

for (const { path, heading } of PREBUILT_PAGES) {
  test(`${path} loads without hydration errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (/hydrat/i.test(message.text())) errors.push(message.text());
    });
    const logInButton = page.getByRole("button", { name: "Log in", exact: true });

    await page.goto(path);
    await expect(logInButton).toBeVisible();

    await page.evaluate(
      ([hasRequestedAccess, accessForm]) => {
        localStorage.setItem(hasRequestedAccess, "true");
        localStorage.setItem(accessForm, JSON.stringify({ email: "listener@example.com" }));
      },
      [storageKeys.hasRequestedAccess, storageKeys.accessForm] as const
    );
    await page.reload();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(logInButton).toBeVisible();

    expect(errors).toEqual([]);
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const { path, heading } of PREBUILT_PAGES) {
    test(`${path} shows its heading`, async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    });
  }
});

test("the page carries its metadata", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Overplayed");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", SITE_URL);

  const metaTags = [
    ['meta[name="description"]', DESCRIPTION],
    ['meta[property="og:type"]', "website"],
    ['meta[property="og:url"]', SITE_URL],
    ['meta[property="og:title"]', "Overplayed — Swipe to Clean Up Your Spotify Playlists"],
    ['meta[property="og:description"]', DESCRIPTION],
  ];
  for (const [selector, content] of metaTags) {
    await expect(page.locator(selector)).toHaveAttribute("content", content);
  }
});
