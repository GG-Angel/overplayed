import type { Page } from "@playwright/test";
import { storageKeys } from "../src/lib/storage";
import { expect, expectClickToLogIn, test } from "./fixtures";

const EMAIL = "listener@example.com";
const REFETCH_INTERVAL_MS = 10_000;

const emailInput = (page: Page) => page.getByLabel("Spotify account email");
const sendButton = (page: Page) => page.getByRole("button", { name: "Send Request" });
const checkButton = (page: Page) => page.getByRole("button", { name: "Check Status" });
const heading = (page: Page, title: string) => page.getByRole("heading", { name: title });

const openPageWithEmail = (page: Page) => page.goto(`/access?email=${encodeURIComponent(EMAIL)}`);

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

  await expect(heading(page, "Check Your Inbox")).toBeVisible();
  expect(queueApi.receivedRequests).toEqual([{ email: EMAIL, "cf-turnstile-response": "token-1" }]);

  queueApi.setAccess(buildQueuedAccess({ position: 2, startTime: "2099-01-01T12:00:00Z" }));
  await skipToNextRefresh(page);

  await expect(page.getByText(`${EMAIL} is #2 in line.`)).toBeVisible();
  await expect(page.getByText(/Access opens at \w+, Jan 1/)).toBeVisible();

  queueApi.setAccess(buildQueuedAccess({ position: 1, startTime: null }));
  await skipToNextRefresh(page);

  await expect(page.getByText("Access opens any moment now.")).toBeVisible();

  queueApi.setAccess({
    status: "active",
    email: EMAIL,
    estimated_end_time: "2099-01-02T12:00:00Z",
  });
  await skipToNextRefresh(page);

  await expect(heading(page, "Account Activated")).toBeVisible();

  await expectClickToLogIn(page, page.getByRole("button", { name: "Log in with Spotify" }));
});

test("the page remembers a request after a reload", async ({ page }) => {
  await page.goto("/access");
  await requestAccess(page);
  await expect(heading(page, "Check Your Inbox")).toBeVisible();

  await page.reload();

  await expect(emailInput(page)).toHaveValue(EMAIL);
  await expect(heading(page, "Verification Pending")).toBeVisible();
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

  await expect(emailInput(page)).toHaveValue(EMAIL);
  await expect(page.getByText(`${EMAIL} is #3 in line.`)).toBeVisible();
});

test("checking an email that never requested access says so", async ({ page, queueApi }) => {
  await page.goto("/access");
  await emailInput(page).fill(EMAIL);
  await checkButton(page).click();

  await expect(heading(page, "No Request Found")).toBeVisible();
  expect(queueApi.receivedRequests).toEqual([]);
});

test("an invalid email is not sent", async ({ page, queueApi }) => {
  await page.goto("/access");
  await emailInput(page).fill("listener@example");
  await emailInput(page).press("Tab");
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  await checkButton(page).click();

  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await expect(heading(page, "No Request Found")).toBeHidden();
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

  await expect(heading(page, "Check Your Inbox")).toBeVisible();
  expect(queueApi.receivedRequests.map((request) => request["cf-turnstile-response"])).toEqual([
    "token-1",
    "token-2",
  ]);
});

test("a user whose access ended can get back in line", async ({ page, queueApi }) => {
  queueApi.setAccess({ status: "access_ended", email: EMAIL });
  await openPageWithEmail(page);
  await expect(heading(page, "Access Ended")).toBeVisible();

  await sendButton(page).click();

  await expect(heading(page, "Check Your Inbox")).toBeVisible();
});

const redirectErrors = [
  { code: "no_access", title: "You don't have access yet" },
  { code: "invalid_token", title: "This verification link has expired" },
  { code: "rate_limited", title: "Too many attempts" },
  { code: "verification_failed", title: "Something went wrong on our end" },
];

for (const { code, title } of redirectErrors) {
  test(`the ${code} redirect explains what went wrong`, async ({ page }) => {
    await page.goto(`/access?error=${code}`);
    await expect(heading(page, title)).toBeVisible();

    await page.getByRole("button", { name: /Understood|Got it/ }).click();

    await expect(heading(page, title)).toBeHidden();
  });
}
