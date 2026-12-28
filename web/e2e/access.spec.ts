import type { Page } from "@playwright/test";
import { storageKeys } from "../src/lib/storage";
import { expect, expectClickToLogIn, test } from "./fixtures";

const EMAIL = "listener@example.com";
const REFETCH_INTERVAL_MS = 10_000;

const emailInput = (page: Page) => page.getByLabel("Your Spotify email");
const sendButton = (page: Page) => page.getByRole("button", { name: "Claim my spot" });
const checkButton = (page: Page) => page.getByRole("button", { name: "Check your place" });
const heading = (page: Page, title: string) => page.getByRole("heading", { name: title });

const openPageWithEmail = (page: Page, otherParams = "") =>
  page.goto(`/access?email=${encodeURIComponent(EMAIL)}${otherParams}`);

const requestAccess = async (page: Page) => {
  await emailInput(page).fill(EMAIL);
  await sendButton(page).click();
};

const skipToNextRefresh = (page: Page) => page.clock.fastForward(REFETCH_INTERVAL_MS);

const buildQueuedAccess = ({
  position,
  startTime,
}: {
  position: number;
  startTime: string | null;
}) =>
  ({
    status: "in_queue",
    email: EMAIL,
    position_in_queue: position,
    estimated_start_time: startTime,
  }) as const;

test("a new user follows their request from the form to logging in", async ({ page, queueApi }) => {
  await page.clock.install();
  await page.goto("/access");
  await requestAccess(page);

  await expect(heading(page, "Check your inbox.")).toBeVisible();
  expect(queueApi.receivedRequests).toEqual([{ email: EMAIL, "cf-turnstile-response": "token-1" }]);

  queueApi.setAccess(buildQueuedAccess({ position: 2, startTime: "2099-01-01T12:00:00Z" }));
  await skipToNextRefresh(page);

  await expect(heading(page, "You're #2 in line.")).toBeVisible();
  await expect(page.getByText(/Your turn should start around \w+, Jan 1/)).toBeVisible();

  queueApi.setAccess(buildQueuedAccess({ position: 1, startTime: null }));
  await skipToNextRefresh(page);

  await expect(page.getByText(/Your turn should start any moment now/)).toBeVisible();

  queueApi.setAccess({
    status: "active",
    email: EMAIL,
    estimated_end_time: "2099-01-02T12:00:00Z",
  });
  await skipToNextRefresh(page);

  await expect(heading(page, "You're in.")).toBeVisible();

  await expectClickToLogIn(page, page.getByRole("button", { name: "Log in with Spotify" }));
});

test("the page remembers a request after a reload", async ({ page }) => {
  await page.goto("/access");
  await requestAccess(page);
  await expect(heading(page, "Check your inbox.")).toBeVisible();

  await page.reload();

  await expect(heading(page, "Check your inbox.")).toBeVisible();
  await expect(page.getByText(EMAIL)).toBeVisible();
});

test("the landing page offers login to a visitor who has requested access", async ({ page }) => {
  const logInButton = page.getByRole("button", { name: "Log in with Spotify" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Request Access" })).toBeVisible();
  await expect(logInButton).toBeHidden();

  await page.evaluate((key) => localStorage.setItem(key, "true"), storageKeys.hasRequestedAccess);
  await page.reload();

  await expect(logInButton).toBeVisible();
});

test("a verification link leads to the user's place in line", async ({ page, queueApi }) => {
  queueApi.setAccess(buildQueuedAccess({ position: 3, startTime: null }));

  await openPageWithEmail(page);

  await expect(heading(page, "You're #3 in line.")).toBeVisible();
});

test("checking an email that never requested access says so", async ({ page, queueApi }) => {
  await page.goto("/access");
  await emailInput(page).fill(EMAIL);
  await checkButton(page).click();

  await expect(page.getByText(`We don't have a request from ${EMAIL} yet.`)).toBeVisible();
  await expect(emailInput(page)).toHaveValue(EMAIL);
  expect(queueApi.receivedRequests).toEqual([]);
});

test("an invalid email is not sent", async ({ page, queueApi }) => {
  await page.goto("/access");
  await emailInput(page).fill("listener@example");
  await emailInput(page).press("Tab");
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  await checkButton(page).click();

  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await expect(page.getByText(/We don't have a request/)).toBeHidden();
  expect(queueApi.receivedRequests).toEqual([]);
});

test("an email error clears once the address is valid", async ({ page }) => {
  await page.goto("/access");
  await emailInput(page).fill("listener@example");
  await emailInput(page).press("Tab");
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  await emailInput(page).fill(EMAIL);

  await expect(page.getByText("Enter a valid email")).toBeHidden();
});

test("a failed request can be sent again with a new Turnstile token", async ({
  page,
  queueApi,
}) => {
  queueApi.requestFailure = { status: 429, detail: "Please try again in an hour." };
  await page.goto("/access");
  await requestAccess(page);
  await expect(page.getByText("Please try again in an hour.")).toBeVisible();

  queueApi.requestFailure = null;
  await sendButton(page).click();

  await expect(heading(page, "Check your inbox.")).toBeVisible();
  expect(queueApi.receivedRequests.map((request) => request["cf-turnstile-response"])).toEqual([
    "token-1",
    "token-2",
  ]);
});

test("a user whose access ended can get back in line", async ({ page, queueApi }) => {
  queueApi.setAccess({ status: "access_ended", email: EMAIL });
  await openPageWithEmail(page);
  await expect(heading(page, "Time's up.")).toBeVisible();

  await expect(emailInput(page)).toHaveValue(EMAIL);
  await page.getByRole("button", { name: "Get back in line" }).click();

  await expect(heading(page, "Check your inbox.")).toBeVisible();
});

test("a waiting user can switch to a different email", async ({ page, queueApi }) => {
  queueApi.setAccess(buildQueuedAccess({ position: 3, startTime: null }));
  await openPageWithEmail(page);

  await page.getByRole("button", { name: "Use a different email" }).click();

  await expect(emailInput(page)).toHaveValue("");
});

const redirectErrors = [
  { code: "no_access", notice: "That Spotify account doesn't have a spot yet." },
  { code: "invalid_token", notice: "That link has expired." },
  { code: "rate_limited", notice: "You've opened that link too many times." },
  { code: "verification_failed", notice: "Something broke on our end." },
];

for (const { code, notice } of redirectErrors) {
  test(`the ${code} redirect explains what went wrong until the next request`, async ({ page }) => {
    await page.goto(`/access?error=${code}`);
    await expect(page.getByText(notice)).toBeVisible();

    await requestAccess(page);

    await expect(heading(page, "Check your inbox.")).toBeVisible();
    await expect(page.getByText(notice)).toBeHidden();
  });
}

test("a failed link is explained to a user who still has to confirm", async ({
  page,
  queueApi,
}) => {
  queueApi.setAccess({ status: "confirmation_pending", email: EMAIL });
  await openPageWithEmail(page, "&error=rate_limited");

  await expect(heading(page, "Check your inbox.")).toBeVisible();
  await expect(page.getByText("You've opened that link too many times.")).toBeVisible();
});
