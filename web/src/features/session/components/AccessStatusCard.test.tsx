import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { CurrentUserResponse } from "@/api/generated/model";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import { formatDateTime } from "@/lib/utils";
import useAuth from "../auth/useAuth";
import AccessStatusCard from "./AccessStatusCard";

vi.mock("../auth/useAuth");

const EMAIL = "listener@example.com";
const START_TIME = "2099-01-01T12:00:00Z";
const END_TIME = "2099-01-02T12:00:00Z";

const PENDING_ACCESS: GetAccessStatusQueryResult = { status: "confirmation_pending", email: EMAIL };
const FAILED_ACCESS: GetAccessStatusQueryResult = { status: "confirmation_failed", email: EMAIL };
const QUEUED_ACCESS: GetAccessStatusQueryResult = {
  status: "in_queue",
  email: EMAIL,
  position_in_queue: 1,
  estimated_start_time: START_TIME,
};
const ACTIVE_ACCESS: GetAccessStatusQueryResult = {
  status: "active",
  email: EMAIL,
  estimated_end_time: END_TIME,
};
const ENDED_ACCESS: GetAccessStatusQueryResult = { status: "access_ended", email: EMAIL };

const login = vi.fn();

const mockAuth = ({ isLoggedIn }: { isLoggedIn: boolean }) => {
  const user = isLoggedIn ? ({ email: EMAIL } as CurrentUserResponse) : undefined;
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ user, login });
};

const renderCard = (access: GetAccessStatusQueryResult, { isFreshRequest = false } = {}) =>
  render(<AccessStatusCard access={access} isFreshRequest={isFreshRequest} />);

beforeEach(() => {
  mockAuth({ isLoggedIn: false });
});

test.each([
  { title: "Verification Pending", access: PENDING_ACCESS },
  { title: "Request Not Confirmed", access: FAILED_ACCESS },
  { title: "Waiting In Queue", access: QUEUED_ACCESS },
  { title: "Account Activated", access: ACTIVE_ACCESS },
  { title: "Access Ended", access: ENDED_ACCESS },
])("shows $title with the user's email", ({ title, access }) => {
  const { container } = renderCard(access);

  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  expect(container).toHaveTextContent(EMAIL);
});

test("points to the inbox right after a request", () => {
  renderCard(PENDING_ACCESS, { isFreshRequest: true });

  expect(screen.getByRole("heading", { name: "Check Your Inbox" })).toBeVisible();
});

test("shows when access is expected to open", () => {
  renderCard(QUEUED_ACCESS);

  expect(screen.getByText(`Access opens at ${formatDateTime(START_TIME)}.`)).toBeVisible();
});

test("says when access is about to open", () => {
  renderCard({ ...QUEUED_ACCESS, estimated_start_time: null });

  expect(screen.getByText("Access opens any moment now.")).toBeVisible();
});

test("offers login to an active user who is logged out", () => {
  renderCard(ACTIVE_ACCESS);

  fireEvent.click(screen.getByRole("button", { name: /Log in with Spotify/ }));

  expect(login).toHaveBeenCalledOnce();
});

test("does not offer login to a user who is logged in", () => {
  mockAuth({ isLoggedIn: true });

  renderCard(ACTIVE_ACCESS);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
