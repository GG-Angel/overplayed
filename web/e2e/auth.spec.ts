import type { Page } from "@playwright/test";
import type {
  CurrentUserResponse,
  PlaylistResponse,
  TrackResponse,
} from "../src/api/generated/model";
import { storageKeys } from "../src/lib/storage";
import { expect, expectClickToLogIn, test } from "./fixtures";

const USER: CurrentUserResponse = {
  id: "listener",
  uri: "spotify:user:listener",
  display_name: "Listener",
  external_urls: { spotify: "https://open.spotify.com/user/listener" },
  email: "listener@example.com",
  images: [],
};

const TRACK: TrackResponse = {
  id: "track",
  uri: "spotify:track:track",
  explicit: false,
  album: {
    id: "album",
    uri: "spotify:album:album",
    album_type: "single",
    release_date: "2026-01-01",
    artists: [],
    total_tracks: 1,
    name: "Album",
    images: [],
    external_urls: { spotify: "https://open.spotify.com/album/album" },
  },
  artists: [],
  duration_ms: 1000,
  name: "Track",
  is_local: false,
  external_urls: { spotify: "https://open.spotify.com/track/track" },
  external_ids: { isrc: "" },
};

const PLAYLIST: PlaylistResponse = {
  id: "playlist",
  uri: "spotify:playlist:playlist",
  collaborative: false,
  description: null,
  images: [],
  name: "Playlist",
  owner: USER,
  public: false,
  snapshot_id: "snapshot",
  tracks: { total: 1 },
  external_urls: { spotify: "https://open.spotify.com/playlist/playlist" },
};

const logInUntilSignOut = async (page: Page) => {
  let isSignedIn = true;
  await page.route("**/api/auth/sign-out", (route) => {
    isSignedIn = false;
    return route.fulfill({ json: { success: true } });
  });
  await page.route("**/api/users/me", (route) =>
    isSignedIn ? route.fulfill({ json: USER }) : route.fulfill({ status: 401, json: {} })
  );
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

test("logging out with unsubmitted cuts goes to the home page", async ({ page }) => {
  await logInUntilSignOut(page);
  await page.route("**/api/playlists/playlist", (route) => route.fulfill({ json: PLAYLIST }));
  await page.route("**/api/playlists/playlist/tracks", (route) =>
    route.fulfill({ body: JSON.stringify(TRACK) })
  );
  await page.addInitScript(([key, swipes]) => sessionStorage.setItem(key, swipes), [
    storageKeys.swipes(PLAYLIST.id, PLAYLIST.snapshot_id),
    JSON.stringify([{ item: TRACK, decision: "dislike" }]),
  ] as const);
  await page.goto("/playlists/playlist/swipe");
  await expect(page.getByText("You've reached the end!")).toBeVisible();

  await page.getByRole("link", { name: "Overplayed" }).click();
  await page.getByRole("button", { name: "Stay" }).click();
  await logOut(page);

  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  await expect(page).toHaveURL("/");
});
