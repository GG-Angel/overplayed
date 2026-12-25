import type { CurrentUserResponse } from "../src/api/generated/model";
import { expect, expectClickToLogIn, test } from "./fixtures";

const USER: CurrentUserResponse = {
  id: "listener",
  uri: "spotify:user:listener",
  display_name: "Listener",
  external_urls: { spotify: "https://open.spotify.com/user/listener" },
  email: "listener@example.com",
  images: [],
};

test("logging in sends the visitor to Spotify", async ({ page }) => {
  await page.goto("/");

  await expectClickToLogIn(page, page.getByRole("button", { name: "Log in", exact: true }));
});

test("a protected page starts login once", async ({ page }) => {
  const signIns: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/auth/sign-in/social")) signIns.push(request.url());
  });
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

    await expect(page.getByRole("heading", { name: "You don't have access yet" })).toBeVisible();
  });
}

test("logging out shows the login button", async ({ page }) => {
  let signOuts = 0;
  await page.route("**/api/auth/sign-out", (route) => {
    signOuts += 1;
    return route.fulfill({ json: { success: true } });
  });
  await page.route("**/api/users/me", (route) =>
    signOuts ? route.fulfill({ status: 401, json: {} }) : route.fulfill({ json: USER })
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Profile picture" }).click();

  await page.getByText("Log out").click();

  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  expect(signOuts).toBe(1);
});
