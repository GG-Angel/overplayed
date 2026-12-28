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

test("Show more reveals the remaining playlists", async ({ page }) => {
  const playlists = Array.from({ length: 8 }, (_, i) => ({
    ...USER_STATS.playlists[0],
    playlist_id: `playlist${i}`,
  }));
  await openStatistics(page, { ...USER_STATS, recent_cuts: [], playlists });
  const names = page.getByText("Unknown playlist");
  await expect(names).toHaveCount(6);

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

test("the decade chart shows the 5 most swiped decades in order", async ({ page }) => {
  const decades = [1, 60, 20, 50, 30, 40].map((num_swipes, i) => ({
    decade: 1970 + i * 10,
    num_swipes,
    num_cuts: 1,
    cut_rate: 1 / num_swipes,
  }));
  await openStatistics(page, { ...USER_STATS, decades });

  await expect(heading(page, "The 1990s aged worst")).toBeVisible();
  await expect(page.getByText(/^\d{4}s$/)).toHaveText([
    "1980s",
    "1990s",
    "2000s",
    "2010s",
    "2020s",
  ]);
});

test("the decade chart is hidden when nothing was cut", async ({ page }) => {
  const decades = [{ decade: 2010, num_swipes: 20, num_cuts: 0, cut_rate: 0 }];
  await openStatistics(page, { ...USER_STATS, decades });

  await expect(heading(page, "Artists you're over")).toBeVisible();
  await expect(heading(page, "aged worst")).toBeHidden();
});

test("statistics without swipes invites swiping a playlist", async ({ page }) => {
  await openStatistics(page, { ...USER_STATS, num_swipes: 0 });

  await expect(heading(page, "Playlists you've cleaned")).toBeHidden();
  await page.getByRole("button", { name: "Choose a Playlist" }).click();

  await expect(page).toHaveURL("/playlists");
});
