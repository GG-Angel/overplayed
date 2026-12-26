import { render } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, test, vi } from "vitest";
import { ProtectedRoute } from "./ProtectedRoute";
import useAuth from "./useAuth";

vi.mock("./useAuth");

const mockUnauthorized = (login: () => Promise<void>) =>
  vi.mocked(useAuth, { partial: true }).mockReturnValue({ isUnauthorized: true, login });

const renderTree = () => (
  <StrictMode>
    <ProtectedRoute>Playlists</ProtectedRoute>
  </StrictMode>
);

test("starts login once", () => {
  const login = vi.fn();
  const newLogin = vi.fn();
  mockUnauthorized(login);
  const { rerender } = render(renderTree());

  mockUnauthorized(newLogin);
  rerender(renderTree());

  expect(login).toHaveBeenCalledOnce();
  expect(newLogin).not.toHaveBeenCalled();
});
