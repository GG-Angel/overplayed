import type { Page } from "@playwright/test";
import { TRACK } from "../src/test/fixtures";
import { expect, installFakePlaylist, logInUntilSignOut, saveDislike, test } from "./fixtures";

const waveformColors = (page: Page) => page.getByLabel("Colors");

const detailedWaveform = (page: Page) => page.getByLabel("Detailed");

const autoplay = (page: Page) => page.getByLabel("Autoplay");

const buildSilentWav = (seconds: number) => {
  const sampleRate = 8000;
  const samples = Buffer.alloc(sampleRate * seconds, 128);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
};

const installTracksWithPreviews = async (page: Page) => {
  const tracks = ["first", "second"].map((id) => ({
    ...TRACK,
    id,
    name: id,
    external_ids: { isrc: id },
  }));
  await page.route("**/api/playlists/playlist/tracks", (route) =>
    route.fulfill({ body: tracks.map((track) => JSON.stringify(track)).join("\n") })
  );
  await page.route(/\/api\/.*(first|second)/, (route) =>
    route.fulfill({
      json: { isrc: "", url: "/preview.wav", expires_at: null, expires_in: null },
    })
  );
  await page.route("**/preview.wav", (route) =>
    route.fulfill({ contentType: "audio/wav", body: buildSilentWav(30) })
  );
};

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
  await waveformColors(page).selectOption("3Band");
  await detailedWaveform(page).check();

  await page.reload();
  await openSettings(page);

  await expect(waveformColors(page)).toHaveValue("threeBand");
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

test("the next song plays automatically by default", async ({ page }) => {
  await installTracksWithPreviews(page);
  await page.reload();
  await page.getByRole("button", { name: "Keep", exact: true }).click();

  await expect(page.getByText("first", { exact: true })).toBeHidden();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("the next song waits for play when autoplay is off", async ({ page }) => {
  await installTracksWithPreviews(page);
  await openSettings(page);
  await autoplay(page).uncheck();
  await page.reload();
  await page.getByRole("button", { name: "Keep", exact: true }).click();

  await expect(page.getByText("first", { exact: true })).toBeHidden();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Keep", exact: true })).not.toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("the review starts from the default choices", async ({ page }) => {
  const backup = page.getByRole("button", { name: "Back up removed songs?" });
  const removeFromLikes = page.getByRole("button", { name: "Remove from liked songs?" });
  await openSettings(page);
  await page.getByLabel("Back up removed songs").uncheck();
  await page.getByLabel("Remove from liked songs").check();

  await saveDislike(page);
  await page.reload();
  await page.getByRole("button", { name: "Finish" }).click();

  await expect(backup).toHaveAttribute("aria-pressed", "false");
  await expect(removeFromLikes).toHaveAttribute("aria-pressed", "true");
});

test("space presses a button reached with the keyboard", async ({ page }) => {
  await installTracksWithPreviews(page);
  await openSettings(page);
  await autoplay(page).uncheck();
  await page.reload();
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(play).toBeEnabled();

  await play.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Mute" })).toBeFocused();
  await page.keyboard.press("Space");

  await expect(page.getByRole("button", { name: "Unmute" })).toBeVisible();
  await expect(play).toBeVisible();
});

test("space plays the song after a button was clicked with the mouse", async ({ page }) => {
  await installTracksWithPreviews(page);
  await openSettings(page);
  await autoplay(page).uncheck();
  await page.reload();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled();

  await page.getByRole("button", { name: "Mute" }).click();
  await page.keyboard.press("Space");

  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Unmute" })).toBeVisible();
});

test("space keeps song after song from the focused Keep button", async ({ page }) => {
  await installTracksWithPreviews(page);
  await page.reload();
  const keep = page.getByRole("button", { name: "Keep", exact: true });
  await expect(keep).toBeEnabled();

  await keep.focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("first", { exact: true })).toBeHidden();
  await expect(keep).toBeEnabled();
  await page.keyboard.press("Space");

  await expect(page.getByText("You've reached the end!")).toBeVisible();
});
