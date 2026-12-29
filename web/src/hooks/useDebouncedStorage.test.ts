import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import useDebouncedStorage from "./useDebouncedStorage";

const DELAY = 500;

const renderVolume = () =>
  renderHook(({ value }) => useDebouncedStorage(localStorage, "volume", value, DELAY), {
    initialProps: { value: 0.3 },
  });

const savedVolume = () => localStorage.getItem("volume");

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test("a burst of changes only saves the last value", () => {
  const save = vi.spyOn(Storage.prototype, "setItem");
  const { rerender } = renderVolume();

  rerender({ value: 0.4 });
  vi.advanceTimersByTime(DELAY - 1);
  rerender({ value: 0.5 });
  vi.advanceTimersByTime(DELAY - 1);
  expect(savedVolume()).toBeNull();
  vi.advanceTimersByTime(1);

  expect(save.mock.calls).toEqual([["volume", "0.5"]]);
});

test("saves the initial value again after another value was saved", () => {
  const { rerender } = renderVolume();
  rerender({ value: 0 });
  vi.advanceTimersByTime(DELAY);

  rerender({ value: 0.3 });
  vi.advanceTimersByTime(DELAY);

  expect(savedVolume()).toBe("0.3");
});

test("drops the pending write when the value returns to the saved one", () => {
  const { rerender } = renderVolume();

  rerender({ value: 0 });
  rerender({ value: 0.3 });
  vi.advanceTimersByTime(DELAY);

  expect(savedVolume()).toBeNull();
});

test("saves a pending value on unmount", () => {
  const { rerender, unmount } = renderVolume();
  rerender({ value: 0.5 });

  unmount();

  expect(savedVolume()).toBe("0.5");
});

test("saves a pending value when the page is left", () => {
  const { rerender } = renderVolume();
  rerender({ value: 0.5 });

  window.dispatchEvent(new Event("pagehide"));

  expect(savedVolume()).toBe("0.5");
});
