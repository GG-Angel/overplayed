import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import { createQueryWrapper, stubApi } from "@/test/api";
import { USER } from "@/test/fixtures";
import DropdownAccessStatusItem from "./DropdownAccessStatusItem";

const { email } = USER;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-01-01T12:00:00Z"), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

test.each<{ description: string; access: GetAccessStatusQueryResult }>([
  {
    description: "Access · 1h 30m left",
    access: { status: "active", email, estimated_end_time: "2026-01-01T13:30:00Z" },
  },
  {
    description: "Access expired",
    access: { status: "active", email, estimated_end_time: "2026-01-01T11:59:00Z" },
  },
  {
    description: "#3 in line",
    access: { status: "in_queue", email, position_in_queue: 3, estimated_start_time: null },
  },
  { description: "Awaiting confirmation", access: { status: "confirmation_pending", email } },
  { description: "Confirmation failed", access: { status: "confirmation_failed", email } },
  { description: "Access expired", access: { status: "access_ended", email } },
])("describes $access.status access as $description", async ({ description, access }) => {
  stubApi({
    "/api/users/me": () => Response.json(USER),
    [`/api/queue/users/${encodeURIComponent(email)}`]: () => Response.json(access),
  });
  render(<DropdownAccessStatusItem />, { wrapper: createQueryWrapper() });

  expect(await screen.findByText(description)).toBeVisible();
});
