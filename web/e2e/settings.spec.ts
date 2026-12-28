import type { Page } from "@playwright/test";
import { expect, installFakePlaylist, logInUntilSignOut, test } from "./fixtures";

const waveformColors = (page: Page) => page.getByLabel("Waveform colors");

const detailedWaveform = (page: Page) => page.getByLabel("Detailed waveform");

const openSettings = async (page: Page) => {
  await page.getByRole("button", { name: "Profile picture" }).click();
  await page.getByText("Settings", { exact: true }).click();
  await expect(waveformColors(page)).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
  await page.goto("/playlists/playlist/swipe");
  await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();
});

test("the waveform settings survive a reload", async ({ page }) => {
  await openSettings(page);
  await expect(waveformColors(page)).toHaveValue("green");
  await waveformColors(page).selectOption("Serato");
  await detailedWaveform(page).check();

  await page.reload();
  await openSettings(page);

  await expect(waveformColors(page)).toHaveValue("serato");
  await expect(detailedWaveform(page)).toBeChecked();
});

test("shortcuts don't swipe while the settings are open", async ({ page }) => {
  const reachedEnd = page.getByText("You've reached the end!");
  await openSettings(page);

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(waveformColors(page)).toBeHidden();
  await expect(reachedEnd).toBeHidden();

  await page.keyboard.press("ArrowRight");
  await expect(reachedEnd).toBeVisible();
});
