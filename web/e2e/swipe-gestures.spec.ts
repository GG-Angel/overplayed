import { expect, type Page } from "@playwright/test";
import { storageKeys } from "../src/lib/storage";
import { PLAYLIST, TRACK } from "../src/test/fixtures";
import { installFakePlaylist, logInUntilSignOut, saveDislike, test } from "./fixtures";

interface SavedSwipe {
  item: { name: string };
  decision: string;
}

const DRAG_DISTANCE = 50;
const FLICK_DURATION_MS = 50;

const pressCard = async (page: Page, name = "Track") => {
  const box = await page.getByRole("img", { name, exact: true }).boundingBox();
  if (!box) {
    throw new Error("No card to drag");
  }
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  return start;
};

const pauseClock = async (page: Page) => {
  await page.clock.install();
  await page.reload();
  await expect(page.getByRole("img", { name: "Track", exact: true })).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);
};

const endOfPlaylist = (page: Page) => page.getByText("You've reached the end!");

test.beforeEach(async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
  await page.goto("/playlists/playlist/swipe");
});

test("a fast short flick swipes the card", async ({ page }) => {
  await pauseClock(page);
  const { x, y } = await pressCard(page);

  await page.mouse.move(x + DRAG_DISTANCE, y);
  await page.clock.runFor(FLICK_DURATION_MS);
  await page.mouse.up();
  await page.clock.resume();

  await expect(endOfPlaylist(page)).toBeVisible();
});

test("a slow short drag does not swipe the card", async ({ page }) => {
  await pauseClock(page);
  const { x, y } = await pressCard(page);

  for (let moved = 10; moved <= DRAG_DISTANCE; moved += 10) {
    await page.clock.runFor(150);
    await page.mouse.move(x + moved, y);
  }
  await page.mouse.up();
  await page.clock.runFor(500);

  await expect(endOfPlaylist(page)).toBeHidden();
});

const INTERRUPTIONS = {
  "pressing S": (page: Page) => page.keyboard.press("s"),
  "pressing W": (page: Page) => page.keyboard.press("w"),
  "tapping Undo": (page: Page) =>
    page.getByRole("button", { name: "Undo", exact: true }).dispatchEvent("click"),
};

for (const [name, interrupt] of Object.entries(INTERRUPTIONS)) {
  test(`${name} while dragging a card still swipes that card`, async ({ page }) => {
    const songs = ["Song 1", "Song 2"].map((song) => ({
      ...TRACK,
      id: song,
      uri: song,
      name: song,
    }));
    await page.route("**/api/playlists/playlist/tracks", (route) =>
      route.fulfill({ body: [TRACK, ...songs].map((track) => JSON.stringify(track)).join("\n") })
    );
    await saveDislike(page);
    await page.clock.install();
    await page.addInitScript("Math.random = () => 0");
    await page.reload();
    const { x, y } = await pressCard(page, "Song 1");

    await page.mouse.move(x + 150, y, { steps: 5 });
    await interrupt(page);
    await page.clock.runFor(200);
    await page.mouse.up();

    await expect
      .poll(async () => {
        const saved = await page.evaluate(
          (storageKey) => sessionStorage.getItem(storageKey),
          storageKeys.swipes(PLAYLIST.id, PLAYLIST.snapshot_id)
        );
        return JSON.parse(saved ?? "[]").map((swipe: SavedSwipe) => [
          swipe.item.name,
          swipe.decision,
        ]);
      })
      .toEqual([
        ["Track", "dislike"],
        ["Song 1", "like"],
      ]);
  });
}
