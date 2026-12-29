import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, test, vi } from "vitest";
import { USER } from "@/test/fixtures";
import { ProtectedRoute } from "./ProtectedRoute";
import useAuth from "./useAuth";

vi.mock("./useAuth");
vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const mockAuth = (auth: Partial<ReturnType<typeof useAuth>>) =>
  vi.mocked(useAuth, { partial: true }).mockReturnValue(auth);

const renderTree = () => (
  <StrictMode>
    <ProtectedRoute>Playlists</ProtectedRoute>
  </StrictMode>
);

test("starts login once", () => {
  const login = vi.fn();
  const newLogin = vi.fn();
  mockAuth({ isUnauthorized: true, login });
  const { rerender } = render(renderTree());

  mockAuth({ isUnauthorized: true, login: newLogin });
  rerender(renderTree());

  expect(login).toHaveBeenCalledOnce();
  expect(newLogin).not.toHaveBeenCalled();
});

test("shows the page to a logged in user", () => {
  mockAuth({ user: USER });

  render(renderTree());

  expect(screen.getByText("Playlists")).toBeVisible();
});

test("shows an error instead of starting login when the user could not be loaded", () => {
  const login = vi.fn();
  mockAuth({ isError: true, login });

  render(renderTree());

  expect(screen.getByText("Failed to Load Your Account")).toBeVisible();
  expect(login).not.toHaveBeenCalled();
});

test("does not start login after logging out", () => {
  const login = vi.fn();
  mockAuth({ user: USER, isLoggingOut: true, login });
  const { rerender } = render(renderTree());

  mockAuth({ isUnauthorized: true, login });
  rerender(renderTree());

  expect(login).not.toHaveBeenCalled();
});
