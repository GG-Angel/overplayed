import { expect, type Page } from "@playwright/test";
import { PLAYLIST } from "../src/test/fixtures";
import { logInUntilSignOut, test } from "./fixtures";

const PLAYLISTS = Array.from({ length: 40 }, (_, i) => ({
  ...PLAYLIST,
  id: `playlist-${i}`,
  name: `Playlist ${i}`,
  tracks: { total: i + 1 },
}));

const listCovers = (page: Page) => page.locator("section").getByRole("img");

const listTop = async (page: Page) => (await listCovers(page).first().boundingBox())?.y ?? NaN;

const waitForLayout = (page: Page) =>
  page.evaluate(
    "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))"
  );

test.beforeEach(async ({ page }) => {
  await logInUntilSignOut(page);
  await page.route("**/api/playlists", (route) => route.fulfill({ json: PLAYLISTS }));
  await page.goto("/playlists");
  await expect(listCovers(page).first()).toHaveAccessibleName("Playlist 39");
});

for (const distance of [0, 288]) {
  test(`changing the sort keeps a list scrolled by ${distance} in place`, async ({ page }) => {
    const top = await listTop(page);
    const scrolledTop = top - distance;
    await listCovers(page).first().hover();
    await page.mouse.wheel(0, distance);
    await expect.poll(() => listTop(page)).toBeCloseTo(scrolledTop, 0);

    await page.getByRole("button", { name: "Track count" }).click();
    await page.getByRole("button", { name: "Track count" }).last().click();
    await expect(listCovers(page).first()).toHaveAccessibleName("Playlist 0");
    await waitForLayout(page);

    expect(await listTop(page)).toBeCloseTo(scrolledTop, 0);
  });
}

test("clearing the search keeps the list at the top", async ({ page }) => {
  const top = await listTop(page);
  const search = page.getByPlaceholder("Search for a playlist");
  await search.fill("Playlist 1");
  await expect(listCovers(page).first()).toHaveAccessibleName("Playlist 19");
  await waitForLayout(page);

  await search.fill("");
  await expect(listCovers(page).first()).toHaveAccessibleName("Playlist 39");
  await waitForLayout(page);

  expect(await listTop(page)).toBeCloseTo(top, 0);
});

test("scrolling the list snaps to the nearest row", async ({ page }) => {
  const top = await listTop(page);
  await listCovers(page).first().hover();
  await page.mouse.wheel(0, 268);
  await expect.poll(() => listTop(page)).toBeCloseTo(top - 288, 0);
});
