import { expect, test } from "vitest";
import { formatCount, formatDuration } from "./utils";

const HOUR = 60 * 60 * 1000;

test.each([
  [999, "999"],
  [1000, "1K"],
  [12_345, "12.3K"],
  [999_999, "1M"],
  [1_234_567, "1.23M"],
])("formatCount shortens %i to %s", (count, expected) => {
  expect(formatCount(count)).toBe(expected);
});

test.each([
  [30_000, "<1m"],
  [5 * 60_000, "5m"],
  [2 * HOUR, "2h 0m"],
  [24 * HOUR - 1, "23h 59m"],
  [1234 * HOUR, "51d 10h"],
])("formatDuration turns %i ms into %s", (ms, expected) => {
  expect(formatDuration(ms)).toBe(expected);
});
