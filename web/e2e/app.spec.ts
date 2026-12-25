import { expect, test } from "./fixtures";

const SITE_URL = "https://overplayed.gaelangel.com/";
const DESCRIPTION =
  "Tinder for your Spotify playlists. Swipe right to keep, left to cut. Clean up years of saved songs in minutes.";

test("a deep link opens its page", async ({ page }) => {
  await page.route("**/api/auth/login", (route) => route.abort("aborted"));

  await page.goto("/statistics");

  await expect(page.getByText("Redirecting to login...")).toBeVisible();
  await expect(page.getByText("Page not found")).toBeHidden();
});

test("an unknown path shows Page not found", async ({ page }) => {
  await page.goto("/nope/nothing");

  await expect(page.getByText("Page not found")).toBeVisible();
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
