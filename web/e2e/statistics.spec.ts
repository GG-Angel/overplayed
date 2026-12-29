import { expect, type Page } from "@playwright/test";
import { USER_STATS } from "../src/test/fixtures";
import { installFakePlaylist, installFakeStats, logInUntilSignOut, test } from "./fixtures";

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

test("the counts end on the exact totals", async ({ page }) => {
  await openStatistics(page);

  await expect(page.locator("data")).toHaveText(["40", "16", "24"]);
});

test("Show more reveals the remaining cuts", async ({ page }) => {
  await openStatistics(page);
  const lastCut = page.getByRole("link", { name: "Cut song 14" });
  await expect(lastCut).toBeHidden();

  await page.getByRole("button", { name: "Show more" }).click();

  await expect(lastCut).toHaveAttribute("href", "https://open.spotify.com/track/cut14");
});

test("Show more reveals the remaining playlists", async ({ page }) => {
  const playlists = Array.from({ length: 8 }, (_, i) => ({
    ...USER_STATS.playlists[0],
    playlist_id: `playlist${i}`,
  }));
  await openStatistics(page, { ...USER_STATS, recent_cuts: [], playlists });
  const names = page.getByText("Unknown playlist");
  await expect(names).toHaveCount(5);

  await page.getByRole("button", { name: "Show more" }).click();

  await expect(names).toHaveCount(8);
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

test("the decade chart shows the 4 most cut decades in order", async ({ page }) => {
  const decades = [10, 40, 5, 20, 25].map((num_cuts, i) => ({ decade: 1980 + i * 10, num_cuts }));
  await openStatistics(page, { ...USER_STATS, decades });

  await expect(heading(page, "The 1990s aged worst")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /^\d+%\d{4}s$/ })).toHaveText([
    "10%1980s",
    "40%1990s",
    "20%2010s",
    "25%2020s",
  ]);
});

test("statistics without swipes invites swiping a playlist", async ({ page }) => {
  await openStatistics(page, { ...USER_STATS, num_swipes: 0 });

  await expect(heading(page, "Playlists you've cleaned")).toBeHidden();
  await page.getByRole("button", { name: "Choose a Playlist" }).click();

  await expect(page).toHaveURL("/playlists");
});
