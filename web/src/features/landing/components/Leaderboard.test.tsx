import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { LeaderboardResponse } from "@/api/generated/model";
import { createQueryWrapper, stubApi } from "@/test/api";
import Leaderboard from "./Leaderboard";

const buildEntry = (name: string | null, totalCuts: number): LeaderboardResponse => ({
  user: { id: `${name}`, display_name: name, picture_url: null },
  metrics: { total_swipes: 100, total_cuts: totalCuts, cut_rate: totalCuts / 100 },
});

const renderLeaderboard = (leaderboard: LeaderboardResponse[]) => {
  stubApi({ "/api/users/leaderboard": () => Response.json(leaderboard) });
  render(<Leaderboard />, { wrapper: createQueryWrapper() });
};

test("shows the top five swipers", async () => {
  renderLeaderboard([
    buildEntry("Ana", 9),
    buildEntry("Ben", 8),
    buildEntry(null, 7),
    buildEntry("Cleo", 2),
    buildEntry("Dan", 1),
    buildEntry("Eve", 0),
  ]);

  const rows = await screen.findAllByRole("listitem");

  expect(rows.map((row) => row.textContent)).toEqual([
    "1Ana9 cuts",
    "2Ben8 cuts",
    "3Unknown7 cuts",
    "4Cleo2 cuts",
    "5Dan1 cut",
  ]);
});

test("invites the first swiper when nobody has swiped", async () => {
  renderLeaderboard([]);

  expect(await screen.findByText(/^Nobody yet/)).toBeVisible();
});

test("says when the leaderboard could not be loaded", async () => {
  stubApi({ "/api/users/leaderboard": () => new Response(null, { status: 500 }) });
  render(<Leaderboard />, { wrapper: createQueryWrapper() });

  expect(await screen.findByText("Couldn't load the leaderboard.")).toBeVisible();
});
