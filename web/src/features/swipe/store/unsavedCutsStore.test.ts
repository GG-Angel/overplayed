import { beforeEach, expect, test, vi } from "vitest";
import { useUnsavedCutsStore } from "./unsavedCutsStore";

const store = () => useUnsavedCutsStore.getState();

beforeEach(() => {
  useUnsavedCutsStore.setState(useUnsavedCutsStore.getInitialState());
});

test("leaves straight away without unsaved cuts", () => {
  const navigate = vi.fn();

  store().leave(navigate);

  expect(navigate).toHaveBeenCalledOnce();
  expect(store().pendingNavigate).toBeNull();
});

test("holds the navigation while there are unsaved cuts", () => {
  const navigate = vi.fn();
  store().setHasUnsavedCuts(true);

  store().leave(navigate);

  expect(navigate).not.toHaveBeenCalled();
  expect(store().pendingNavigate).toBe(navigate);
});

test("staying drops the navigation", () => {
  const navigate = vi.fn();
  store().setHasUnsavedCuts(true);
  store().leave(navigate);

  store().stay();

  expect(navigate).not.toHaveBeenCalled();
  expect(store().pendingNavigate).toBeNull();
});

test("proceeding runs the navigation", () => {
  const navigate = vi.fn();
  store().setHasUnsavedCuts(true);
  store().leave(navigate);

  store().proceed();

  expect(navigate).toHaveBeenCalledOnce();
  expect(store().pendingNavigate).toBeNull();
});

test("clearing the unsaved cuts drops the navigation", () => {
  const navigate = vi.fn();
  store().setHasUnsavedCuts(true);
  store().leave(navigate);

  store().setHasUnsavedCuts(false);

  expect(navigate).not.toHaveBeenCalled();
  expect(store().pendingNavigate).toBeNull();
});
