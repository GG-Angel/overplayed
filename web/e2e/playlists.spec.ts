import { PLAYLIST } from "../src/test/fixtures";
import { expect, logInUntilSignOut, test } from "./fixtures";

const PLAYLISTS = Array.from({ length: 40 }, (_, i) => ({
  ...PLAYLIST,
  id: `playlist-${i}`,
  name: `Playlist ${i}`,
  tracks: { total: i + 1 },
}));

for (const distance of [0, 288]) {
  test(`changing the sort keeps a list scrolled by ${distance} in place`, async ({ page }) => {
    await logInUntilSignOut(page);
    await page.route("**/api/playlists", (route) => route.fulfill({ json: PLAYLISTS }));
    await page.goto("/playlists");
    const covers = page.locator("section").getByRole("img");
    await expect(covers.first()).toHaveAccessibleName("Playlist 39");
    await covers.first().hover();
    await page.mouse.wheel(0, distance);
    await page.waitForTimeout(200);
    const position = await covers.first().boundingBox();

    await page.getByRole("button", { name: "Track count" }).click();
    await page.getByRole("button", { name: "Track count" }).last().click();
    await expect(covers.first()).toHaveAccessibleName("Playlist 0");
    await page.waitForTimeout(200);

    expect(await covers.first().boundingBox()).toEqual(position);
  });
}
