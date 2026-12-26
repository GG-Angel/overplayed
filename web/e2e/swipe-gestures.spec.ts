import type { Page } from "@playwright/test";
import { expect, installFakePlaylist, logInUntilSignOut, test } from "./fixtures";

const DRAG_DISTANCE = 50;

const pressCard = async (page: Page) => {
  const box = await page.getByRole("img", { name: "Track", exact: true }).boundingBox();
  if (!box) throw new Error("No card to drag");
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  return start;
};

const endOfPlaylist = (page: Page) => page.getByText("You've reached the end!");

test.beforeEach(async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
  await page.goto("/playlists/playlist/swipe");
});

test("a fast short flick swipes the card", async ({ page }) => {
  const { x, y } = await pressCard(page);

  await page.mouse.move(x + DRAG_DISTANCE, y, { steps: 2 });
  await page.mouse.up();

  await expect(endOfPlaylist(page)).toBeVisible();
});

test("a slow short drag does not swipe the card", async ({ page }) => {
  const { x, y } = await pressCard(page);

  for (let moved = 10; moved <= DRAG_DISTANCE; moved += 10) {
    await page.waitForTimeout(150);
    await page.mouse.move(x + moved, y);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);

  await expect(endOfPlaylist(page)).toBeHidden();
});
