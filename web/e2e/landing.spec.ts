import { expect } from "@playwright/test";
import { USER_STATS } from "../src/test/fixtures";
import { installFakePlaylist, installFakeStats, logInUntilSignOut, test } from "./fixtures";

const STARTING_CUTS = 9;
const PILE_LIMIT = 17;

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

  test("the buttons are disabled while a card is being swiped", async ({ page }) => {
    const removeButton = page.getByRole("button", { name: "Remove" });
    const keepButton = page.getByRole("button", { name: "Keep" });
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 60_000);

    await keepButton.click();
    await expect(removeButton).toBeDisabled();
    await expect(keepButton).toBeDisabled();

    await page.clock.resume();
    await expect(removeButton).toBeEnabled();
    await expect(keepButton).toBeEnabled();
  });

  test("a button's tooltip waits for a hover and stays hidden after a click", async ({ page }) => {
    const removeButton = page.getByRole("button", { name: "Remove" });
    const tooltip = page.getByText("Remove", { exact: true });

    await removeButton.hover();
    await expect(tooltip).toBeHidden();
    await expect(tooltip).toBeVisible();

    await removeButton.click();
    await expect(removeButton).toBeEnabled();
    await expect(tooltip).not.toBeAttached();

    await page.mouse.move(0, 0);
    await removeButton.hover();
    await expect(tooltip).toBeVisible();
  });

  test("the oldest song leaves the pile once it is full", async ({ page }) => {
    const pile = page.getByTestId("cut-pile").locator("> *");
    const oldestSong = await pile.first().innerText();

    for (let cuts = STARTING_CUTS; cuts <= PILE_LIMIT; cuts++) {
      await page.getByRole("button", { name: "Remove" }).click();
      await expect(pile).toHaveCount(Math.min(cuts + 1, PILE_LIMIT));
    }

    await expect(pile).toHaveCount(PILE_LIMIT);
    await expect(pile.first()).not.toHaveText(oldestSong, { useInnerText: true });
  });

  test("a kept song stays out of the pile", async ({ page }) => {
    const keepButton = page.getByRole("button", { name: "Keep" });
    await keepButton.click();
    await expect(keepButton).toBeEnabled();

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

test("the swipe demo resumes after a card is dragged out of it", async ({ page }) => {
  await page.goto("/");
  const pile = page.getByTestId("cut-pile").locator("> *");
  const removeButton = await page.getByRole("button", { name: "Remove" }).boundingBox();
  if (!removeButton) {
    throw new Error("The swipe demo is not visible");
  }
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.mouse.move(removeButton.x, removeButton.y - 150);
  await page.mouse.down();
  await page.mouse.move(removeButton.x - 300, removeButton.y - 150, { steps: 10 });
  await page.mouse.up();

  await expect(pile).toHaveCount(STARTING_CUTS + 3, { timeout: 10_000 });
});

test("a logged in user can start on their largest playlist", async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
  await installFakeStats(page, USER_STATS);
  await page.goto("/");

  await page.getByRole("button", { name: "Clean up this playlist" }).click();

  await expect(page).toHaveURL("/playlists/playlist/swipe");
});

test("the global stats count up once they scroll into view", async ({ page }) => {
  await installFakeStats(page, USER_STATS);
  await page.goto("/");
  const startingStats = page.getByText("800 songs swiped.");
  await expect(startingStats).toBeVisible();

  await startingStats.scrollIntoViewIfNeeded();

  await expect(page.getByText("1,000 songs swiped.")).toBeVisible();
  await expect(page.getByText("25.0% didn't make the cut.")).toBeVisible();
});

test("the global stats skip the count-up with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await installFakeStats(page, USER_STATS);
  await page.goto("/");

  const finalStats = page.getByText("1,000 songs swiped.");
  await expect(finalStats).toBeVisible();
  await expect(finalStats).not.toBeInViewport();
});

test("the navbar stays at the top while the page scrolls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("cut-pile")).toBeVisible();

  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();

  await expect(page.getByRole("heading", { level: 1 })).not.toBeInViewport();
  await expect(page.getByRole("button", { name: "Log in" }).first()).toBeInViewport({ ratio: 1 });
});
