import type { Page } from "@playwright/test";
import {
  expect,
  installFakePlaylist,
  installFakeStats,
  logInUntilSignOut,
  test,
  USER_STATS,
} from "./fixtures";

const TRACK_HEADINGS = ["Artists you're over", "The 2010s aged worst", "The graveyard"];

const heading = (page: Page, name: string) => page.getByRole("heading", { name });

const openStatistics = async (page: Page, userStats = USER_STATS) => {
  await installFakeStats(page, userStats);
  await page.goto("/statistics");
  await expect(heading(page, "Your Statistics")).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
});

test("statistics shows every section", async ({ page }) => {
  await openStatistics(page);

  for (const name of ["You're a ruthless swiper", ...TRACK_HEADINGS, "Playlists you've cleaned"]) {
    await expect(heading(page, name)).toBeVisible();
  }
  await expect(page.getByText("of music you no longer have to skip")).toBeVisible();
  await expect(page.getByText("Playlist", { exact: true })).toBeVisible();
  await expect(page.getByText("16 of 40 cut")).toBeVisible();
});

test("Show more reveals the remaining cuts", async ({ page }) => {
  await openStatistics(page);
  const lastCut = page.getByRole("link", { name: "Cut song 14" });
  await expect(lastCut).toBeHidden();

  await page.getByRole("button", { name: "Show more" }).click();

  await expect(lastCut).toHaveAttribute("href", "https://open.spotify.com/track/cut14");
});

test("sections without track data are hidden", async ({ page }) => {
  await openStatistics(page, {
    ...USER_STATS,
    time_saved_ms: 0,
    top_cut_artists: [],
    decades: [],
    recent_cuts: [],
  });

  await expect(heading(page, "Playlists you've cleaned")).toBeVisible();
  for (const name of ["Artists you're over", /aged worst/, "The graveyard"]) {
    await expect(page.getByRole("heading", { name })).toBeHidden();
  }
  await expect(page.getByText("of music you no longer have to skip")).toBeHidden();
});

for (const { name, width, numDecades, label } of [
  { name: "in full with few decades", width: 1280, numDecades: 8, label: "2020s" },
  { name: "shortened with many decades", width: 1280, numDecades: 9, label: "20s" },
  { name: "shortened on a phone", width: 375, numDecades: 2, label: "20s" },
]) {
  test(`decade labels are ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const decades = Array.from({ length: numDecades }, (_, i) => ({
      decade: 2020 - (numDecades - 1 - i) * 10,
      num_swipes: 20,
      num_cuts: 10,
      cut_rate: 0.5,
    }));
    await openStatistics(page, { ...USER_STATS, decades });

    const latestLabel = page.getByRole("listitem").filter({ hasText: "2020s" }).locator("> p");
    await expect(latestLabel).toHaveText(label, { useInnerText: true });
  });
}

test("statistics without swipes invites swiping a playlist", async ({ page }) => {
  await openStatistics(page, { ...USER_STATS, num_swipes: 0 });

  await expect(heading(page, "Playlists you've cleaned")).toBeHidden();
  await page.getByRole("button", { name: "Choose a Playlist" }).click();

  await expect(page).toHaveURL("/playlists");
});
