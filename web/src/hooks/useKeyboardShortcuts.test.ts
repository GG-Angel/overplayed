import { fireEvent, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import useKeyboardShortcuts from "./useKeyboardShortcuts";

const SHORTCUTS = { like: { keys: ["arrowright", "d"], label: "Keep" } };

const renderShortcuts = (enabled?: boolean) => {
  const like = vi.fn();
  renderHook(() => useKeyboardShortcuts(SHORTCUTS, { like }, enabled));
  return like;
};

test.each([{ key: "d" }, { key: "D", shiftKey: true }, { key: "ArrowRight" }])(
  "runs the shortcut for $key instead of the browser default",
  (init) => {
    const like = renderShortcuts();

    const isBrowserDefaultKept = fireEvent.keyDown(window, init);

    expect(like).toHaveBeenCalledOnce();
    expect(isBrowserDefaultKept).toBe(false);
  }
);

test.each(["ctrlKey", "metaKey", "altKey"])("leaves %s combinations to the browser", (modifier) => {
  const like = renderShortcuts();

  const isBrowserDefaultKept = fireEvent.keyDown(window, { key: "d", [modifier]: true });

  expect(like).not.toHaveBeenCalled();
  expect(isBrowserDefaultKept).toBe(true);
});

test("ignores shortcuts while disabled", () => {
  const like = renderShortcuts(false);

  fireEvent.keyDown(window, { key: "d" });

  expect(like).not.toHaveBeenCalled();
});

test("arrow keys move a focused slider instead of running a shortcut", () => {
  const like = renderShortcuts();
  const slider = Object.assign(document.createElement("input"), { type: "range" });
  document.body.append(slider);
  slider.focus();

  const isBrowserDefaultKept = fireEvent.keyDown(slider, { key: "ArrowRight" });
  fireEvent.keyDown(slider, { key: "d" });
  slider.remove();

  expect(isBrowserDefaultKept).toBe(true);
  expect(like).toHaveBeenCalledOnce();
});
