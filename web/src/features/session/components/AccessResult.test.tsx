import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import useAuth from "../auth/useAuth";
import AccessResult from "./AccessResult";

vi.mock("../auth/useAuth");

type AccessResultProps = ComponentProps<typeof AccessResult>;

type ResultState = {
  requestAccess?: Partial<AccessResultProps["requestAccess"]>;
  accessStatus?: Partial<AccessResultProps["accessStatus"]>;
};

const CHECKED_EMAIL = "checked@example.com";
const SUBMITTED_EMAIL = "submitted@example.com";
const PENDING_ACCESS: GetAccessStatusQueryResult = {
  status: "confirmation_pending",
  email: CHECKED_EMAIL,
};

const buildApiError = (status: number, detail?: string) =>
  Object.assign(new Error("Request failed"), {
    status,
    info: { type: "problem", title: "Problem", status, detail },
  });

const buildFailedRequest = (detail?: string): ResultState["requestAccess"] => ({
  isError: true,
  error: buildApiError(500, detail),
  variables: { data: { email: SUBMITTED_EMAIL, "cf-turnstile-response": "token" } },
});

const renderResult = ({ requestAccess = {}, accessStatus = {} }: ResultState) =>
  render(
    <AccessResult
      email={CHECKED_EMAIL}
      requestAccess={requestAccess as AccessResultProps["requestAccess"]}
      accessStatus={accessStatus as AccessResultProps["accessStatus"]}
    />
  );

beforeEach(() => {
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ user: undefined });
});

test("shows nothing before an email is checked", () => {
  const { container } = renderResult({});

  expect(container).toBeEmptyDOMElement();
});

test("replaces the previous status while a request is being sent", () => {
  renderResult({ requestAccess: { isPending: true }, accessStatus: { data: PENDING_ACCESS } });

  expect(screen.getByText("Sending your request...")).toBeVisible();
  expect(screen.queryByText("Verification Pending")).not.toBeInTheDocument();
});

test("shows that the first status is loading", () => {
  renderResult({ accessStatus: { isFetching: true } });

  expect(screen.getByText("Checking your status...")).toBeVisible();
});

test("keeps the last status while it refreshes", () => {
  renderResult({ accessStatus: { isFetching: true, data: PENDING_ACCESS } });

  expect(screen.getByText("Verification Pending")).toBeVisible();
});

test("keeps the last status when a refresh fails", () => {
  renderResult({ accessStatus: { data: PENDING_ACCESS, error: buildApiError(500) } });

  expect(screen.getByText("Verification Pending")).toBeVisible();
});

test("shows the reason the API gives for a failed request", () => {
  renderResult({ requestAccess: buildFailedRequest("Please try again in an hour.") });

  expect(screen.getByText("Please try again in an hour.")).toBeVisible();
});

test("names the submitted email when the API gives no reason", () => {
  renderResult({ requestAccess: buildFailedRequest() });

  expect(
    screen.getByText(`Failed to send your request for ${SUBMITTED_EMAIL}. Please try again.`)
  ).toBeVisible();
});

test("says when an email has no request", () => {
  renderResult({ accessStatus: { error: buildApiError(404) } });

  expect(screen.getByText("No Request Found")).toBeVisible();
});

test("says when the status could not be loaded", () => {
  renderResult({ accessStatus: { error: buildApiError(500) } });

  expect(screen.getByText(`Failed to load the status for ${CHECKED_EMAIL}.`)).toBeVisible();
});
