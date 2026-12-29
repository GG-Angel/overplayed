import type { Page } from "@playwright/test";
import { storageKeys } from "../src/lib/storage";
import {
  expect,
  expectClickToLogIn,
  installFakePlaylist,
  logInUntilSignOut,
  recordSignIns,
  saveDislike,
  test,
} from "./fixtures";

test("logging in sends the visitor to Spotify", async ({ page }) => {
  await page.goto("/");

  await expectClickToLogIn(page, page.getByRole("button", { name: "Log in", exact: true }));
});

test("a protected page starts login once", async ({ page }) => {
  const signIns = recordSignIns(page);
  const spotifyVisit = page.waitForRequest("https://accounts.spotify.com/**");

  await page.goto("/playlists");
  await spotifyVisit;

  expect(signIns).toHaveLength(1);
});

const signInFailures = [
  { name: "a rate limited", respond: { status: 429, json: { message: "Too many requests" } } },
  { name: "an aborted", respond: null },
];

for (const { name, respond } of signInFailures) {
  test(`${name} sign-in request goes to the access page`, async ({ page }) => {
    await page.route("**/api/auth/sign-in/social", (route) =>
      respond ? route.fulfill(respond) : route.abort()
    );
    await page.goto("/");

    await page.getByRole("button", { name: "Log in", exact: true }).click();

    await expect(page.getByText("That Spotify account doesn't have a spot yet.")).toBeVisible();
    const hasRequestedAccess = await page.evaluate(
      (key) => localStorage.getItem(key),
      storageKeys.hasRequestedAccess
    );
    expect(hasRequestedAccess).toBeNull();
  });
}

const logOut = async (page: Page) => {
  const signOut = page.waitForRequest("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Profile picture" }).click();
  await page.getByText("Log out").click();
  await signOut;
};

test("logging out shows the login button", async ({ page }) => {
  await logInUntilSignOut(page);
  await page.goto("/");

  await logOut(page);

  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
});

test("logging out of a protected page goes to the home page", async ({ page }) => {
  const signIns = recordSignIns(page);
  await logInUntilSignOut(page);
  await page.goto("/statistics");

  await logOut(page);

  await expect(page.getByRole("button", { name: "Request Access" })).toBeVisible();
  await expect(page).toHaveURL("/");
  expect(signIns).toEqual([]);
});

test("logging out does not start a login while the home page loads", async ({ page }) => {
  const signIns = recordSignIns(page);
  let releaseHome = (): void => undefined;
  const homeReleased = new Promise<void>((resolve) => {
    releaseHome = resolve;
  });
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      await homeReleased;
      await route.fallback();
    }
  );
  await logInUntilSignOut(page);
  await page.goto("/statistics");

  await logOut(page);
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  releaseHome();

  await expect(page).toHaveURL("/");
  expect(signIns).toEqual([]);
});

test("logging out with unsubmitted cuts goes to the home page", async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
  await saveDislike(page);
  await page.goto("/playlists/playlist/swipe");
  await expect(page.getByText("You've reached the end!")).toBeVisible();

  await page.getByRole("link", { name: "Overplayed" }).click();
  await page.getByRole("button", { name: "Stay" }).click();
  await logOut(page);

  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  await expect(page).toHaveURL("/");
});
