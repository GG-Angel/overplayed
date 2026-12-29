import { expect, test, vi } from "vitest";
import { PLACEHOLDER_IMAGE_URL } from "./constants";
import {
  extractImageUrl,
  formatCount,
  formatDuration,
  formatPercentage,
  shuffleArray,
  sliceArrayWrapped,
} from "./utils";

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

test("formatPercentage turns a ratio into a percentage with one decimal", () => {
  expect(formatPercentage(0.12345)).toBe("12.3%");
});

test("extractImageUrl picks the first image for large and the last for small", () => {
  const images = ["large", "medium", "small"].map((url) => ({ url, height: null, width: null }));

  expect(extractImageUrl(images, "lg")).toBe("large");
  expect(extractImageUrl(images, "sm")).toBe("small");
});

test("extractImageUrl falls back to the placeholder without images", () => {
  expect(extractImageUrl([], "lg")).toBe(PLACEHOLDER_IMAGE_URL);
});

test("shuffleArray keeps every item and leaves the original alone", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const tracks = ["a", "b", "c", "d"];

  const shuffled = shuffleArray(tracks);

  expect(shuffled).not.toEqual(tracks);
  expect(shuffled.toSorted((a, b) => a.localeCompare(b))).toEqual(tracks);
  expect(tracks).toEqual(["a", "b", "c", "d"]);
});

test.each([
  [0, 3, ["a", "b", "c"]],
  [1, 4, ["b", "c", "d"]],
  [2, 5, ["c", "d", "a"]],
  [7, 10, ["d", "a", "b"]],
])("sliceArrayWrapped from %i to %i wraps around the end", (start, end, expected) => {
  expect(sliceArrayWrapped(["a", "b", "c", "d"], start, end)).toEqual(expected);
});
