import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { QueueOverviewResponse } from "@/api/generated/model";
import type { GetAccessStatusQueryResult } from "@/api/generated/queue";
import { formatDateTime } from "@/lib/utils";
import QueueOverview from "./QueueOverview";

const EMAIL = "listener@example.com";
const NEXT_AVAILABLE_TIME = "2099-01-01T12:00:00Z";
const ACTIVE_ACCESS: GetAccessStatusQueryResult = {
  status: "active",
  email: EMAIL,
  estimated_end_time: "2099-01-02T12:00:00Z",
};

const buildFullQueue = (numWaiting: number): QueueOverviewResponse => ({
  total_slots: 5,
  filled_slots: 5,
  open_slots: 0,
  num_waiting: numWaiting,
  next_available_time: NEXT_AVAILABLE_TIME,
});

const buildQueuedAccess = (position: number): GetAccessStatusQueryResult => ({
  status: "in_queue",
  email: EMAIL,
  position_in_queue: position,
  estimated_start_time: null,
});

const renderQueue = (overview: QueueOverviewResponse, access?: GetAccessStatusQueryResult) =>
  render(<QueueOverview overview={overview} access={access} />);

test("shows which spots are open", () => {
  renderQueue({ ...buildFullQueue(0), filled_slots: 3, open_slots: 2, next_available_time: null });

  expect(screen.getAllByText("Taken")).toHaveLength(3);
  expect(screen.getAllByText("Open")).toHaveLength(2);
  expect(screen.getByText("3 of 5 spots taken. No line right now.")).toBeVisible();
});

test.each([
  { numWaiting: 0, line: "No line right now." },
  { numWaiting: 1, line: "1 person in line." },
  { numWaiting: 2, line: "2 people in line." },
])("says when someone joining a line of $numWaiting would start", ({ numWaiting, line }) => {
  renderQueue(buildFullQueue(numWaiting));

  const startTime = formatDateTime(NEXT_AVAILABLE_TIME);
  expect(screen.getByText(`${line} Join now to start around ${startTime}.`)).toBeVisible();
});

test("gives an active user one of the taken spots", () => {
  renderQueue(buildFullQueue(2), ACTIVE_ACCESS);

  expect(screen.getAllByText("Taken")).toHaveLength(4);
  expect(screen.getByText("You")).toBeVisible();
  expect(screen.getByText("2 people in line.")).toBeVisible();
});

test.each([
  { position: 1, message: "You're next." },
  { position: 2, message: "1 person ahead of you." },
  { position: 3, message: "2 people ahead of you." },
])("tells the user at #$position who is ahead", ({ position, message }) => {
  renderQueue(buildFullQueue(3), buildQueuedAccess(position));

  expect(screen.getByText(message)).toBeVisible();
});

test.each([
  { name: "everyone in a short line", numWaiting: 7, shown: "1234567" },
  { name: "how many more are in a long line", numWaiting: 40, shown: "123456+34" },
  { name: "a user near the front of a long line", numWaiting: 40, position: 6, shown: "123456+34" },
  { name: "a user far back in a long line", numWaiting: 40, position: 23, shown: "12345…23" },
])("shows $name", ({ numWaiting, position, shown }) => {
  renderQueue(buildFullQueue(numWaiting), position ? buildQueuedAccess(position) : undefined);

  expect(screen.getByText("1").parentElement).toHaveTextContent(shown);
});
