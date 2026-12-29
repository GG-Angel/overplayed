import { beforeEach, expect, test, vi } from "vitest";
import { loadFromStorage, saveToStorage } from "./storage";

beforeEach(() => {
  localStorage.clear();
});

test("loads the value that was saved", () => {
  saveToStorage(localStorage, "form", { email: "listener@example.com" });

  expect(loadFromStorage(localStorage, "form", null)).toEqual({ email: "listener@example.com" });
});

test("falls back to the default for a missing key", () => {
  expect(loadFromStorage(localStorage, "volume", 0.3)).toBe(0.3);
});

test("falls back to the default for malformed JSON", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  localStorage.setItem("volume", "{oops");

  expect(loadFromStorage(localStorage, "volume", 0.3)).toBe(0.3);
});
