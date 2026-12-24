import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { CurrentUserResponse } from "@/api/generated/model";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import { formatDateTime } from "@/lib/utils";
import useAuth from "../auth/useAuth";
import AccessStatusCard from "./AccessStatusCard";

vi.mock("../auth/useAuth");

const EMAIL = "listener@example.com";
const TIME = "2099-01-01T12:00:00Z";
const ACTIVE_ACCESS: GetAccessStatusQueryResult = {
  status: "active",
  email: EMAIL,
  estimated_end_time: TIME,
};

const login = vi.fn();

const signIn = (user: CurrentUserResponse | undefined) =>
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ user, login });

const renderCard = (access: GetAccessStatusQueryResult, isFreshRequest = false) =>
  render(<AccessStatusCard access={access} isFreshRequest={isFreshRequest} />);

beforeEach(() => {
  signIn(undefined);
});

test.each<[string, GetAccessStatusQueryResult]>([
  ["Verification Pending", { status: "confirmation_pending", email: EMAIL }],
  ["Request Not Confirmed", { status: "confirmation_failed", email: EMAIL }],
  [
    "Waiting In Queue",
    { status: "in_queue", email: EMAIL, position_in_queue: 1, estimated_start_time: TIME },
  ],
  ["Account Activated", ACTIVE_ACCESS],
  ["Access Ended", { status: "access_ended", email: EMAIL }],
])("shows %s with the user's email", (title, access) => {
  const { container } = renderCard(access);
  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  expect(container).toHaveTextContent(EMAIL);
});

test("points to the inbox right after a request", () => {
  renderCard({ status: "confirmation_pending", email: EMAIL }, true);
  expect(screen.getByRole("heading", { name: "Check Your Inbox" })).toBeVisible();
});

test("shows when access opens, or that it is about to", () => {
  const queued = { status: "in_queue", email: EMAIL, position_in_queue: 1 } as const;

  const { unmount } = renderCard({ ...queued, estimated_start_time: TIME });
  expect(screen.getByText(`Access opens at ${formatDateTime(TIME)}.`)).toBeVisible();
  unmount();

  renderCard({ ...queued, estimated_start_time: null });
  expect(screen.getByText("Access opens any moment now.")).toBeVisible();
});

test("offers login to an active user who is logged out", () => {
  renderCard(ACTIVE_ACCESS);
  fireEvent.click(screen.getByRole("button", { name: /Log in with Spotify/ }));
  expect(login).toHaveBeenCalledOnce();
});

test("does not offer login to a user who is logged in", () => {
  signIn({} as CurrentUserResponse);
  renderCard(ACTIVE_ACCESS);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
