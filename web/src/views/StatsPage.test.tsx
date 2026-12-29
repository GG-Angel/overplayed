import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { createQueryWrapper, stubApi } from "@/test/api";
import { GLOBAL_STATS, USER_STATS } from "@/test/fixtures";
import StatsPage from "./StatsPage";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

test("keeps the loaded stats when a refresh fails", async () => {
  const loadUserStats = vi
    .fn(() => new Response(null, { status: 500 }))
    .mockReturnValueOnce(Response.json({ ...USER_STATS, num_swipes: 0 }));
  stubApi({
    "/api/stats": () => Response.json(GLOBAL_STATS),
    "/api/stats/me": loadUserStats,
    "/api/playlists": () => Response.json([]),
  });
  render(<StatsPage />, { wrapper: createQueryWrapper() });
  await screen.findByText("Nothing to show yet");

  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await waitFor(() => expect(loadUserStats).toHaveBeenCalledTimes(2));
  await act(() => new Promise((resolve) => setTimeout(resolve)));

  expect(screen.getByText("Nothing to show yet")).toBeVisible();
});
