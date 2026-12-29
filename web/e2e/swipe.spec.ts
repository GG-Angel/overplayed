import { expect, type Page, type Route } from "@playwright/test";
import { installFakePlaylist, logInUntilSignOut, saveDislike, test } from "./fixtures";

const SWIPE_URL = "/playlists/playlist/swipe";

const leaveDialog = (page: Page) =>
  page.getByRole("heading", { name: "Leave without submitting?" });

const clickButton = (page: Page, name: string) => page.getByRole("button", { name }).click();

const openPlaylist = async (page: Page) => {
  await page.getByRole("button", { name: "Playlist 1 track" }).click();
  await expect(page.getByText("You've reached the end!")).toBeVisible();
};

const openSavedSwipes = async (page: Page) => {
  await saveDislike(page);
  await page.goto("/playlists");
  await openPlaylist(page);
};

const failSubmission = async (page: Page) => {
  await page.route("**/api/playlists/playlist/swipes", (route) =>
    route.fulfill({ status: 500, json: {} })
  );
  await clickButton(page, "Finish");
  await clickButton(page, "Remove 1 Song");
  await expect(page.getByText("Submission Failed")).toBeVisible();
};

const recordSubmissions = async (page: Page, respond: (route: Route) => Promise<void>) => {
  const submissionIds: string[] = [];
  await page.route("**/api/playlists/playlist/swipes", (route) => {
    submissionIds.push(route.request().postDataJSON().submission_id);
    return respond(route);
  });
  return submissionIds;
};

const acceptSubmission = (route: Route) => route.fulfill({ json: { backup_playlist: null } });

const cutTrackAndSubmit = async (page: Page) => {
  await page.goto(SWIPE_URL);
  await clickButton(page, "Remove");
  await clickButton(page, "Finish");
  await clickButton(page, "Remove 1 Song");
};

test.beforeEach(async ({ page }) => {
  await logInUntilSignOut(page);
  await installFakePlaylist(page);
});

test("the logo asks before leaving with unsubmitted cuts", async ({ page }) => {
  await openSavedSwipes(page);
  const logo = page.getByRole("link", { name: "Overplayed" });

  await logo.click();
  await expect(leaveDialog(page)).toBeVisible();
  await clickButton(page, "Stay");
  await expect(leaveDialog(page)).toBeHidden();
  await expect(page).toHaveURL(SWIPE_URL);

  await logo.click();
  await clickButton(page, "Leave");
  await expect(page).toHaveURL("/");
  await expect(leaveDialog(page)).toBeHidden();
});

test("the logo leaves without asking when there are no cuts", async ({ page }) => {
  await page.goto(SWIPE_URL);
  await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();

  await page.getByRole("link", { name: "Overplayed" }).click();

  await expect(page).toHaveURL("/");
  await expect(leaveDialog(page)).toBeHidden();
});

test("Statistics asks before leaving with unsubmitted cuts", async ({ page }) => {
  await openSavedSwipes(page);

  await clickButton(page, "Profile picture");
  await page.getByText("Statistics").click();
  await expect(leaveDialog(page)).toBeVisible();
  await clickButton(page, "Leave");

  await expect(page).toHaveURL("/statistics");
  await expect(leaveDialog(page)).toBeHidden();
});

test("Return Home after a failed submission asks and replaces the review page", async ({
  page,
}) => {
  await openSavedSwipes(page);
  await failSubmission(page);

  await clickButton(page, "Return Home");
  await expect(leaveDialog(page)).toBeVisible();
  await clickButton(page, "Leave");
  await expect(page).toHaveURL("/");
  await page.goBack();

  await expect(page).toHaveURL(SWIPE_URL);
});

test("removed tracks pile up behind the success message", async ({ page }) => {
  await openSavedSwipes(page);
  await page.route("**/api/playlists/playlist/swipes", (route) =>
    route.fulfill({ json: { backup_playlist: null } })
  );

  await clickButton(page, "Finish");
  await clickButton(page, "Remove 1 Song");

  await expect(page.getByText("Tracks Removed!")).toBeVisible();
  await expect(page.getByText("Track", { exact: true })).toBeVisible();
  await clickButton(page, "Return Home");
  await expect(page).toHaveURL("/");
});

test("submitting sends every swipe with its track details", async ({ page }) => {
  await openSavedSwipes(page);
  await page.route("**/api/playlists/playlist/swipes", (route) =>
    route.fulfill({ json: { backup_playlist: null } })
  );
  const submission = page.waitForRequest("**/api/playlists/playlist/swipes");

  await clickButton(page, "Finish");
  await clickButton(page, "Remove 1 Song");

  expect((await submission).postDataJSON().swipes).toEqual([
    {
      uri: "spotify:track:track",
      name: "Track",
      artist: "Artist",
      cover_url: null,
      duration_ms: 1000,
      release_year: 2026,
      was_cut: true,
    },
  ]);
});

test("Back leaves without asking and returning restores the swipe", async ({ page }) => {
  await openSavedSwipes(page);

  await page.goBack();
  await expect(page).toHaveURL("/playlists");
  await expect(leaveDialog(page)).toBeHidden();

  await openPlaylist(page);
});

test("Back closes the open dialog for good", async ({ page }) => {
  await openSavedSwipes(page);
  await page.getByRole("link", { name: "Overplayed" }).click();
  await expect(leaveDialog(page)).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL("/playlists");
  await expect(leaveDialog(page)).toBeHidden();

  await openPlaylist(page);
  await expect(leaveDialog(page)).toBeHidden();
});

test("the swipe and options survive going from review to swipe and back", async ({ page }) => {
  await openSavedSwipes(page);
  const backup = page.getByRole("button", { name: "Back up removed songs?" });

  await clickButton(page, "Finish");
  await backup.click();
  await clickButton(page, "Keep Swiping");
  await clickButton(page, "Finish");

  await expect(backup).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Remove 1 Song" })).toBeVisible();
});

test("a song taken off the review list is no longer cut", async ({ page }) => {
  await page.goto(SWIPE_URL);
  await clickButton(page, "Remove");
  await clickButton(page, "Finish");

  await clickButton(page, "Undo Track");

  await expect(page.getByText("Nothing to Remove!")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nothing to Remove!")).toBeVisible();
});

test("refreshing the review page keeps the swipe", async ({ page }) => {
  await page.goto(SWIPE_URL);
  await clickButton(page, "Remove");
  await clickButton(page, "Finish");
  await expect(page.getByRole("heading", { name: "Remove 1 song?" })).toBeVisible();

  await page.reload();

  await expect(page.getByRole("button", { name: "Remove 1 Song" })).toBeVisible();
});

test("refreshing after a submission does not submit again", async ({ page }) => {
  const submissionIds = await recordSubmissions(page, acceptSubmission);
  await cutTrackAndSubmit(page);
  await expect(page.getByText("Tracks Removed!")).toBeVisible();

  await page.reload();

  await expect(page.getByText("No Tracks Swiped")).toBeVisible();
  expect(submissionIds).toHaveLength(1);
});

test("refreshing during a submission returns to review without submitting again", async ({
  page,
}) => {
  const submissionIds = await recordSubmissions(page, () => Promise.resolve());
  await cutTrackAndSubmit(page);
  await expect(page.getByText("Submitting to Spotify")).toBeVisible();
  await expect.poll(() => submissionIds).toHaveLength(1);

  await page.reload();

  await expect(page.getByRole("button", { name: "Remove 1 Song" })).toBeVisible();
  expect(submissionIds).toHaveLength(1);
});

test("Back and Forward after a submission do not submit again", async ({ page }) => {
  const submissionIds = await recordSubmissions(page, acceptSubmission);
  await cutTrackAndSubmit(page);
  await expect(page.getByText("Tracks Removed!")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(SWIPE_URL);
  await page.goForward();

  await expect(page.getByText("No Tracks Swiped")).toBeVisible();
  expect(submissionIds).toHaveLength(1);
});

test("Back after a submission reloads the playlist without the removed tracks", async ({
  page,
}) => {
  await recordSubmissions(page, acceptSubmission);
  await cutTrackAndSubmit(page);
  await expect(page.getByText("Tracks Removed!")).toBeVisible();
  await page.route("**/api/playlists/playlist/tracks", (route) => route.fulfill({ body: "" }));

  await page.goBack();

  await expect(page).toHaveURL(SWIPE_URL);
  await expect(page.getByText("This Playlist is Empty")).toBeVisible();
});

test("Try Again reuses the submission id", async ({ page }) => {
  const submissionIds = await recordSubmissions(page, (route) =>
    route.fulfill({ status: 500, json: {} })
  );
  await cutTrackAndSubmit(page);

  await clickButton(page, "Try Again");

  await expect.poll(() => submissionIds).toHaveLength(2);
  expect(submissionIds[1]).toBe(submissionIds[0]);
});

test("hovering the progress bar shows recent swipes and their titles", async ({ page }) => {
  await page.goto(SWIPE_URL);
  const progress = page.getByRole("region", { name: "Swipe progress" });
  const recentSwipes = page.getByRole("list", { name: "Recent swipes" });

  await clickButton(page, "Remove");
  await expect(page.getByText("You've reached the end!")).toBeVisible();
  await expect(recentSwipes).toBeHidden();

  await progress.hover();
  await expect(recentSwipes).toBeVisible();

  await recentSwipes.getByRole("img", { name: "Track, disliked" }).hover();
  await expect(recentSwipes.getByText("Track", { exact: true })).toBeVisible();

  await clickButton(page, "Undo");
  await expect(recentSwipes).toBeHidden();
});

test("recent swipes stay hidden on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 1023, height: 800 });
  await openSavedSwipes(page);

  await page.getByRole("region", { name: "Swipe progress" }).hover();

  await expect(page.getByRole("list", { name: "Recent swipes" })).toBeHidden();
});

test("the swipe page fits a small phone without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await page.goto(SWIPE_URL);

  await expect(page.getByRole("button", { name: "Finish" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("main").locator("> :last-child")).toBeInViewport({ ratio: 1 });
});

test.describe("on a phone held sideways", () => {
  test.use({ viewport: { width: 667, height: 300 }, hasTouch: true, isMobile: true });

  test("every control fits beside the card", async ({ page }) => {
    await page.goto(SWIPE_URL);

    for (const name of ["Shuffle", "Undo", "Remove", "Play", "Finish", "Keep"]) {
      await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
    }
    const overflow = await page.evaluate(
      "(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)(document.querySelector('main'))"
    );
    expect(overflow).toBe(0);
  });
});
