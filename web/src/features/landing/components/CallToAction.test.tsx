import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { PlaylistResponse } from "@/api/generated/model";
import { LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { storageKeys } from "@/lib/storage";
import { createQueryWrapper, stubApi } from "@/test/api";
import { GLOBAL_STATS, PLAYLIST, USER } from "@/test/fixtures";
import CallToAction from "./CallToAction";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const LIKED_SONGS: PlaylistResponse = {
  ...PLAYLIST,
  id: LIKED_SONGS_PLAYLIST_ID,
  name: "Liked Songs",
  tracks: { total: 9000 },
};
const SMALL_PLAYLIST: PlaylistResponse = { ...PLAYLIST, name: "Gym", tracks: { total: 20 } };
const LARGE_PLAYLIST: PlaylistResponse = { ...PLAYLIST, name: "Road Trip", tracks: { total: 300 } };

interface LoggedInApi {
  playlists: PlaylistResponse[];
  respondWithStats?: () => Response;
}

const renderLoggedIn = ({
  playlists,
  respondWithStats = () => Response.json(GLOBAL_STATS),
}: LoggedInApi) => {
  stubApi({
    "/api/users/me": () => Response.json(USER),
    "/api/playlists": () => Response.json(playlists),
    "/api/stats": respondWithStats,
  });
  return render(<CallToAction />, { wrapper: createQueryWrapper() });
};

test("suggests cutting the largest playlist other than the liked songs", async () => {
  const { container } = renderLoggedIn({
    playlists: [LIKED_SONGS, SMALL_PLAYLIST, LARGE_PLAYLIST],
  });

  await screen.findByRole("button", { name: "Clean up this playlist" });

  expect(container).toHaveTextContent("Road Trip has 300 tracks. You could probably cut 75.");
});

test.each<LoggedInApi & { missing: string }>([
  { missing: "other playlists", playlists: [LIKED_SONGS] },
  { missing: "songs to cut", playlists: [{ ...PLAYLIST, tracks: { total: 0 } }] },
  {
    missing: "stats",
    playlists: [LARGE_PLAYLIST],
    respondWithStats: () => new Response(null, { status: 500 }),
  },
])("links to the playlists without $missing", async (api) => {
  renderLoggedIn(api);

  expect(await screen.findByRole("button", { name: "View your playlists" })).toBeVisible();
});

test("remembers that the user has access for their next login", async () => {
  localStorage.clear();
  renderLoggedIn({ playlists: [LARGE_PLAYLIST] });

  await screen.findByRole("button", { name: "Clean up this playlist" });

  expect(localStorage.getItem(storageKeys.hasRequestedAccess)).toBe("true");
});
