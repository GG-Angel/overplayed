import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { createQueryWrapper, stubApi } from "@/test/api";
import { USER } from "@/test/fixtures";
import { authClient } from "./authClient";
import useAuth from "./useAuth";

vi.mock("./authClient", () => ({ authClient: { signOut: vi.fn() } }));

const renderAuth = () => renderHook(useAuth, { wrapper: createQueryWrapper() });

test.each([
  { status: 401, isUnauthorized: true, isError: false },
  { status: 500, isUnauthorized: false, isError: true },
])(
  "a $status response sets isUnauthorized to $isUnauthorized and isError to $isError",
  async ({ status, ...failure }) => {
    stubApi({ "/api/users/me": () => new Response(null, { status }) });

    const { result } = renderAuth();

    await waitFor(() => expect(result.current).toMatchObject(failure));
  }
);

test("logging out clears the user", async () => {
  let isLoggedIn = true;
  stubApi({
    "/api/users/me": () => (isLoggedIn ? Response.json(USER) : new Response(null, { status: 401 })),
  });
  vi.mocked(authClient.signOut).mockImplementation(async () => {
    isLoggedIn = false;
  });
  const { result } = renderAuth();
  await waitFor(() => expect(result.current.user).toEqual(USER));

  act(() => result.current.logout());

  await waitFor(() => expect(result.current.isUnauthorized).toBe(true));
  expect(result.current.user).toBeUndefined();
});
