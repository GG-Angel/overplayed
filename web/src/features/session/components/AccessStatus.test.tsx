import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { CurrentUserResponse } from "@/api/generated/model";
import { formatDateTime } from "@/lib/utils";
import useAuth from "../auth/useAuth";
import AccessStatus, { type OngoingAccess } from "./AccessStatus";

vi.mock("../auth/useAuth");

const EMAIL = "listener@example.com";
const START_TIME = "2099-01-01T12:00:00Z";
const END_TIME = "2099-01-02T12:00:00Z";

const PENDING_ACCESS: OngoingAccess = { status: "confirmation_pending", email: EMAIL };
const QUEUED_ACCESS: OngoingAccess = {
  status: "in_queue",
  email: EMAIL,
  position_in_queue: 3,
  estimated_start_time: START_TIME,
};
const ACTIVE_ACCESS: OngoingAccess = {
  status: "active",
  email: EMAIL,
  estimated_end_time: END_TIME,
};

const login = vi.fn();
const onChangeEmail = vi.fn();

const mockAuth = ({ isLoggedIn }: { isLoggedIn: boolean }) => {
  const user = isLoggedIn ? ({ email: EMAIL } as CurrentUserResponse) : undefined;
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ user, login });
};

const renderStatus = (access: OngoingAccess) =>
  render(<AccessStatus access={access} onChangeEmail={onChangeEmail} />);

beforeEach(() => {
  mockAuth({ isLoggedIn: false });
});

test.each([
  { title: "Check your inbox.", access: PENDING_ACCESS },
  { title: "You're #3 in line.", access: QUEUED_ACCESS },
  { title: "You're in. Go cut something.", access: ACTIVE_ACCESS },
])("says $title with the user's email", ({ title, access }) => {
  const { container } = renderStatus(access);

  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  expect(container).toHaveTextContent(EMAIL);
});

test("shows when a turn is expected to start", () => {
  const { container } = renderStatus(QUEUED_ACCESS);

  expect(container).toHaveTextContent(
    `Your turn should start around ${formatDateTime(START_TIME)}.`
  );
});

test("says when a turn is about to start", () => {
  const { container } = renderStatus({ ...QUEUED_ACCESS, estimated_start_time: null });

  expect(container).toHaveTextContent("Your turn should start any moment now.");
});

test("shows when an active turn ends", () => {
  const { container } = renderStatus(ACTIVE_ACCESS);

  expect(container).toHaveTextContent(`Your spot is yours until ${formatDateTime(END_TIME)}.`);
});

test("offers login to an active user who is logged out", () => {
  renderStatus(ACTIVE_ACCESS);

  fireEvent.click(screen.getByRole("button", { name: "Log in with Spotify" }));

  expect(login).toHaveBeenCalledOnce();
});

test("does not offer login to a user who is logged in", () => {
  mockAuth({ isLoggedIn: true });

  renderStatus(ACTIVE_ACCESS);

  expect(screen.queryByRole("button", { name: "Log in with Spotify" })).not.toBeInTheDocument();
});

test("lets the user switch to a different email", () => {
  renderStatus(QUEUED_ACCESS);

  fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));

  expect(onChangeEmail).toHaveBeenCalledOnce();
});
