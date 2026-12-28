import {
  expect,
  installFakePlaylist,
  installFakeStats,
  logInUntilSignOut,
  test,
  USER_STATS,
} from "./fixtures";

const STARTING_CUTS = 9;

test.describe("the swipe demo", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("cut-pile").locator("> *")).toHaveCount(STARTING_CUTS);
  });

  test("a removed song lands in the pile", async ({ page }) => {
    await page.getByRole("button", { name: "Remove" }).click();

    await expect(page.getByTestId("cut-pile").locator("> *")).toHaveCount(STARTING_CUTS + 1);
  });

  test("a kept song stays out of the pile", async ({ page }) => {
    await page.getByRole("button", { name: "Keep" }).click();
    await page.waitForTimeout(500);

    await expect(page.getByTestId("cut-pile").locator("> *")).toHaveCount(STARTING_CUTS);
  });
});

test("the swipe demo keeps going while the pointer is over it", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Keep" }).hover();

  await expect(page.getByTestId("cut-pile").locator("> *")).toHaveCount(STARTING_CUTS + 2, {
    timeout: 10_000,
  });
});

test("a logged in user can start on their largest playlist", async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
  await installFakeStats(page, USER_STATS);
  await page.goto("/");

  await page.getByRole("button", { name: "Start swiping it" }).click();

  await expect(page).toHaveURL("/playlists/playlist/swipe");
});
