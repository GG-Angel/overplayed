import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { QueueOverviewResponse } from "@/api/generated/model";
import { formatDateTime } from "@/lib/utils";
import AvailabilityMeter from "./AvailabilityMeter";

const NEXT_AVAILABLE_TIME = "2099-01-01T12:00:00Z";
const FULL_QUEUE: QueueOverviewResponse = {
  total_slots: 5,
  filled_slots: 5,
  open_slots: 0,
  num_waiting: 2,
  next_available_time: NEXT_AVAILABLE_TIME,
};

const buildOpenQueue = (openSlots: number): QueueOverviewResponse => ({
  total_slots: 5,
  filled_slots: 5 - openSlots,
  open_slots: openSlots,
  num_waiting: 0,
  next_available_time: null,
});

test.each([
  [1, "There is 1 slot available — claim your spot!"],
  [3, "There are 3 slots available — claim your spot!"],
])("invites users in when %i are open", (openSlots, message) => {
  render(<AvailabilityMeter overview={buildOpenQueue(openSlots)} />);
  expect(screen.getByText(message)).toBeVisible();
});

test.each([
  [1, "No slots are available. 1 user is in line."],
  [2, "No slots are available. 2 users are in line."],
])("shows the line and the next opening when full with %i waiting", (numWaiting, message) => {
  render(<AvailabilityMeter overview={{ ...FULL_QUEUE, num_waiting: numWaiting }} />);
  expect(screen.getByText(message)).toBeVisible();
  expect(
    screen.getByText(`Earliest available time: ${formatDateTime(NEXT_AVAILABLE_TIME)}`)
  ).toBeVisible();
});
