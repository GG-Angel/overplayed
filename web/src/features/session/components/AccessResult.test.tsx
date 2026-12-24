import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import useAuth from "../auth/useAuth";
import AccessResult from "./AccessResult";

vi.mock("../auth/useAuth");

type AccessResultProps = ComponentProps<typeof AccessResult>;

const CHECKED_EMAIL = "checked@example.com";
const PENDING_ACCESS: GetAccessStatusQueryResult = {
  status: "confirmation_pending",
  email: CHECKED_EMAIL,
};

const buildError = (status: number, detail?: string) =>
  Object.assign(new Error("Request failed"), {
    status,
    info: { type: "problem", title: "Problem", status, detail },
  });

const renderResult = (
  requestAccess: Partial<AccessResultProps["requestAccess"]>,
  accessStatus: Partial<AccessResultProps["accessStatus"]>
) =>
  render(
    <AccessResult
      email={CHECKED_EMAIL}
      requestAccess={requestAccess as AccessResultProps["requestAccess"]}
      accessStatus={accessStatus as AccessResultProps["accessStatus"]}
    />
  );

const buildFailedRequest = (detail?: string) => ({
  isError: true as const,
  error: buildError(500, detail),
  variables: { data: { email: "submitted@example.com", "cf-turnstile-response": "token" } },
});

beforeEach(() => {
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ user: undefined });
});

test("shows nothing before an email is checked", () => {
  const { container } = renderResult({}, {});
  expect(container).toBeEmptyDOMElement();
});

test("shows that a request is being sent over the previous status", () => {
  renderResult({ isPending: true }, { data: PENDING_ACCESS });
  expect(screen.getByText("Sending your request...")).toBeVisible();
  expect(screen.queryByText("Verification Pending")).not.toBeInTheDocument();
});

test("shows that a status is loading only until there is one to show", () => {
  const { unmount } = renderResult({}, { isFetching: true });
  expect(screen.getByText("Checking your status...")).toBeVisible();
  unmount();

  renderResult({}, { isFetching: true, data: PENDING_ACCESS });
  expect(screen.getByText("Verification Pending")).toBeVisible();
});

test("shows why a request failed when the API says", () => {
  renderResult(buildFailedRequest("Please try again in an hour."), {});
  expect(screen.getByText("Please try again in an hour.")).toBeVisible();
});

test("names the submitted email when the API gives no reason", () => {
  renderResult(buildFailedRequest(), {});
  expect(
    screen.getByText("Failed to send your request for submitted@example.com. Please try again.")
  ).toBeVisible();
});

test("tells an unknown email apart from a failed check", () => {
  const { unmount } = renderResult({}, { error: buildError(404) });
  expect(screen.getByText("No Request Found")).toBeVisible();
  unmount();

  renderResult({}, { error: buildError(500) });
  expect(screen.getByText(`Failed to load the status for ${CHECKED_EMAIL}.`)).toBeVisible();
});

test("keeps the last status when a refresh fails", () => {
  renderResult({}, { data: PENDING_ACCESS, error: buildError(500) });
  expect(screen.getByText("Verification Pending")).toBeVisible();
});
