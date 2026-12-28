import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { QueueOverviewResponse } from "@/api/generated/model";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import AccessIntro from "./AccessIntro";

const EMAIL = "listener@example.com";

const buildOverview = (openSlots: number): QueueOverviewResponse => ({
  total_slots: 5,
  filled_slots: 5 - openSlots,
  open_slots: openSlots,
  num_waiting: 0,
  next_available_time: null,
});

const expectTitle = (title: string) =>
  expect(screen.getByRole("heading", { name: title })).toBeVisible();

test.each([
  { openSlots: 0, title: "It's a full house. Get in line." },
  { openSlots: 1, title: "There's a spot open. Take it." },
  { openSlots: 3, title: "There are 3 spots open. Take one." },
])("says $title when $openSlots spots are open", ({ openSlots, title }) => {
  render(<AccessIntro overview={buildOverview(openSlots)} access={undefined} />);

  expectTitle(title);
});

test.each<{ status: "access_ended" | "confirmation_failed"; title: string }>([
  { status: "access_ended", title: "Time's up. Go again?" },
  { status: "confirmation_failed", title: "Your link didn't work. Get a new one." },
])("says $title after $status", ({ status, title }) => {
  const access: GetAccessStatusQueryResult = { status, email: EMAIL };

  render(<AccessIntro overview={buildOverview(3)} access={access} />);

  expectTitle(title);
});
