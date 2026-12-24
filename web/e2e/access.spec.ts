import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const EMAIL = "listener@example.com";
const REFETCH_INTERVAL_MS = 10_000;

const emailInput = (page: Page) => page.getByLabel("Spotify account email");
const sendButton = (page: Page) => page.getByRole("button", { name: "Send Request" });
const checkButton = (page: Page) => page.getByRole("button", { name: "Check Status" });
const card = (page: Page, title: string) => page.getByRole("heading", { name: title });

const requestAccess = async (page: Page, email = EMAIL) => {
  await emailInput(page).fill(email);
  await sendButton(page).click();
};

test("a new user follows their request from the form to logging in", async ({ page, queueApi }) => {
  await page.clock.install();
  await page.goto("/access");
  await requestAccess(page);

  await expect(card(page, "Check Your Inbox")).toBeVisible();
  expect(queueApi.receivedRequests).toEqual([{ email: EMAIL, "cf-turnstile-response": "token-1" }]);

  queueApi.setAccess({
    status: "in_queue",
    email: EMAIL,
    position_in_queue: 2,
    estimated_start_time: "2099-01-01T12:00:00Z",
  });
  await page.clock.fastForward(REFETCH_INTERVAL_MS);

  await expect(page.getByText(`${EMAIL} is #2 in line.`)).toBeVisible();
  await expect(page.getByText(/Access opens at .*2099/)).toBeVisible();

  queueApi.setAccess({
    status: "in_queue",
    email: EMAIL,
    position_in_queue: 1,
    estimated_start_time: null,
  });
  await page.clock.fastForward(REFETCH_INTERVAL_MS);

  await expect(page.getByText("Access opens any moment now.")).toBeVisible();

  queueApi.setAccess({
    status: "active",
    email: EMAIL,
    estimated_end_time: "2099-01-02T12:00:00Z",
  });
  await page.clock.fastForward(REFETCH_INTERVAL_MS);

  await expect(card(page, "Account Activated")).toBeVisible();

  await page.getByRole("button", { name: "Log in with Spotify" }).click();

  await expect(page).toHaveURL("/api/auth/login");
});

test("the page remembers a request after a reload", async ({ page }) => {
  await page.goto("/access");
  await requestAccess(page);
  await expect(card(page, "Check Your Inbox")).toBeVisible();

  await page.reload();

  await expect(emailInput(page)).toHaveValue(EMAIL);
  await expect(card(page, "Verification Pending")).toBeVisible();
});

test("a verification link leads to the user's place in line", async ({ page, queueApi }) => {
  queueApi.setAccess({
    status: "in_queue",
    email: EMAIL,
    position_in_queue: 3,
    estimated_start_time: null,
  });

  await page.goto(`/access?email=${encodeURIComponent(EMAIL)}`);

  await expect(emailInput(page)).toHaveValue(EMAIL);
  await expect(page.getByText(`${EMAIL} is #3 in line.`)).toBeVisible();
});

test("checking an email that never requested access says so", async ({ page, queueApi }) => {
  await page.goto("/access");
  await emailInput(page).fill(EMAIL);
  await checkButton(page).click();

  await expect(card(page, "No Request Found")).toBeVisible();
  expect(queueApi.receivedRequests).toEqual([]);
});

test("an invalid email is not sent", async ({ page, queueApi }) => {
  await page.goto("/access");
  await emailInput(page).fill("listener@example");
  await emailInput(page).press("Tab");
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  await checkButton(page).click();

  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await expect(card(page, "No Request Found")).toBeHidden();
  expect(queueApi.receivedRequests).toEqual([]);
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

  await expect(card(page, "Check Your Inbox")).toBeVisible();
  expect(queueApi.receivedRequests.map((request) => request["cf-turnstile-response"])).toEqual([
    "token-1",
    "token-2",
  ]);
});

test("a user whose access ended can get back in line", async ({ page, queueApi }) => {
  queueApi.setAccess({ status: "access_ended", email: EMAIL });
  await page.goto(`/access?email=${encodeURIComponent(EMAIL)}`);
  await expect(card(page, "Access Ended")).toBeVisible();

  await sendButton(page).click();

  await expect(card(page, "Check Your Inbox")).toBeVisible();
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
    await expect(card(page, title)).toBeVisible();

    await page.getByRole("button", { name: /Understood|Got it/ }).click();

    await expect(card(page, title)).toBeHidden();
  });
}
