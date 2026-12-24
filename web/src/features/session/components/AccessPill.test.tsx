import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type GetAccessStatusQueryResult, useGetAccessStatus } from "@/api/generated/queue";
import useAuth from "../auth/useAuth";
import AccessPill from "./AccessPill";

vi.mock("../auth/useAuth");
vi.mock("@/api/generated/queue");

const EMAIL = "listener@example.com";
const NOW = new Date("2026-01-01T12:00:00Z");
const MINUTE_MS = 60 * 1000;

const buildActiveAccess = ({ minutesLeft }: { minutesLeft: number }) => {
  const endTime = new Date(NOW.getTime() + minutesLeft * MINUTE_MS);
  return {
    status: "active",
    email: EMAIL,
    estimated_end_time: endTime.toISOString(),
  } satisfies GetAccessStatusQueryResult;
};

const renderPill = (access: GetAccessStatusQueryResult) => {
  vi.mocked(useGetAccessStatus, { partial: true }).mockReturnValue({ data: access });
  return render(<AccessPill />);
};

const passMinutes = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * MINUTE_MS));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ user: undefined });
});

afterEach(() => {
  vi.useRealTimers();
});

test("appears once two hours are left and counts down to the end", () => {
  const { container } = renderPill(buildActiveAccess({ minutesLeft: 121 }));

  expect(container).toBeEmptyDOMElement();

  passMinutes(1);

  expect(screen.getByText("2h 0m")).toBeVisible();

  passMinutes(90);

  expect(screen.getByText("30m")).toBeVisible();

  passMinutes(30);

  expect(screen.getByText("Expired")).toBeVisible();
});

test("stays hidden for a user without access", () => {
  const { container } = renderPill({ status: "access_ended", email: EMAIL });

  expect(container).toBeEmptyDOMElement();
});
