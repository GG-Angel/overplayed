import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Swipe } from "@/features/swipe/store/swipeStore";
import { renderSwipeSession, TRACKS } from "@/features/swipe/test/swipeSession";
import { LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { PLAYLIST } from "@/test/fixtures";
import ReviewSwipesPage from "./ReviewSwipesPage";

vi.mock("next/navigation", () => ({
  useParams: () => ({ playlistId: "playlist" }),
  useRouter: () => ({}),
}));
vi.mock("canvas-confetti", () => ({ default: () => undefined }));

const SUBMIT_URL = "/api/playlists/playlist/swipes";
const [A, B] = TRACKS;
const SWIPES: Swipe[] = [
  { item: A, decision: "like" },
  { item: B, decision: "dislike" },
];

const clickButton = async (name: RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));

const renderReview = (submit: () => Response) =>
  renderSwipeSession(<ReviewSwipesPage />, {
    savedSwipes: SWIPES,
    routes: { [SUBMIT_URL]: submit },
  });

test("submits kept and cut tracks with the chosen options, and the same again on retry", async () => {
  const { api } = renderReview(() => new Response(null, { status: 500 }));
  const getSubmissions = () =>
    api.mock.calls
      .filter(([url]) => url === SUBMIT_URL)
      .map(([, init]): unknown => JSON.parse(String(init?.body)));

  await clickButton(/Back up removed songs/);
  await clickButton(/Remove from liked songs/);
  await clickButton(/Remove 1 Song/);
  await clickButton(/Try Again/);

  await waitFor(() => expect(getSubmissions()).toHaveLength(2));
  const [first, second] = getSubmissions();
  expect(first).toMatchObject({
    options: { backup_enabled: false, remove_from_likes: true },
    swipes: [
      { uri: "A", was_cut: false },
      { uri: "B", was_cut: true },
    ],
  });
  expect(second).toEqual(first);
  await screen.findByText("Submission Failed");
});

test("shows the share of the playlist removed and opens the backup", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  renderReview(() => Response.json({ backup_playlist: PLAYLIST }));

  await clickButton(/Remove 1 Song/);

  expect(await screen.findByText("33.3%")).toBeVisible();
  await clickButton(/Open Backup Playlist/);
  expect(open.mock.calls[0][0]).toBe(PLAYLIST.external_urls.spotify);
});

test("offers no backup to open when none was made", async () => {
  renderReview(() => Response.json({ backup_playlist: null }));

  await clickButton(/Remove 1 Song/);

  await screen.findByText("Tracks Removed!");
  expect(screen.queryByRole("button", { name: /Open Backup Playlist/ })).not.toBeInTheDocument();
});

test("does not offer to remove from liked songs when reviewing liked songs", async () => {
  renderSwipeSession(<ReviewSwipesPage />, {
    playlist: { ...PLAYLIST, id: LIKED_SONGS_PLAYLIST_ID },
    savedSwipes: SWIPES,
  });

  await screen.findByRole("button", { name: /Back up removed songs/ });
  expect(screen.queryByRole("button", { name: /Remove from liked songs/ })).not.toBeInTheDocument();
});

test("has nothing to remove when every track was kept", async () => {
  renderSwipeSession(<ReviewSwipesPage />, { savedSwipes: [{ item: A, decision: "like" }] });

  expect(await screen.findByText("Nothing to Remove!")).toBeVisible();
});
