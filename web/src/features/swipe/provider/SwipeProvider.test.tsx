import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { PLAYLIST } from "@/test/fixtures";
import { useUnsavedCutsStore } from "../store/unsavedCutsStore";
import { encodeTracks, renderSwipeSession, TRACKS } from "../test/swipeSession";
import { useSwipeContext, useSwipeStore } from "./SwipeContext";

vi.mock("next/navigation", () => ({
  useParams: () => ({ playlistId: "playlist" }),
  useRouter: () => ({}),
}));

const [A, B] = TRACKS;

const TrackOrder = () => {
  const { tracks } = useSwipeContext();
  const shuffle = useSwipeStore((state) => state.shuffle);

  return (
    <button type="button" onClick={() => shuffle(tracks.length)}>
      {tracks.map((track) => track.name).join(" ")}
    </button>
  );
};

test("puts saved swipes first without repeating them", async () => {
  renderSwipeSession(<TrackOrder />, { savedSwipes: [{ item: B, decision: "like" }] });

  expect(await screen.findByText("B A C")).toBeVisible();
});

test("shuffles behind the saved swipes", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  renderSwipeSession(<TrackOrder />, { savedSwipes: [{ item: B, decision: "like" }] });

  fireEvent.click(await screen.findByText("B A C"));

  expect(screen.getByText("B C A")).toBeVisible();
});

test.each([
  [
    "Failed to Load Playlist",
    { "/api/playlists/playlist": () => new Response(null, { status: 500 }) },
  ],
  [
    "Failed to Load Tracks",
    { "/api/playlists/playlist/tracks": () => new Response(null, { status: 500 }) },
  ],
  ["This Playlist is Empty", { "/api/playlists/playlist/tracks": () => new Response("") }],
])("shows %s", async (message, routes) => {
  renderSwipeSession(<TrackOrder />, { routes });

  expect(await screen.findByText(message)).toBeVisible();
});

test("keeps the session when the network reconnects", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const loadPlaylist = vi.fn(() => Response.json(PLAYLIST));
  const loadTracks = vi
    .fn<() => Response | Promise<Response>>(() => new Promise(() => undefined))
    .mockReturnValueOnce(new Response(encodeTracks(TRACKS)));
  renderSwipeSession(<TrackOrder />, {
    routes: {
      "/api/playlists/playlist": loadPlaylist,
      "/api/playlists/playlist/tracks": loadTracks,
    },
  });
  fireEvent.click(await screen.findByText("A B C"));

  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await waitFor(() => expect(loadPlaylist).toHaveBeenCalledTimes(2));

  expect(screen.getByText("B C A")).toBeVisible();
});

test("reports unsaved cuts until it unmounts", async () => {
  const { unmount } = renderSwipeSession(<TrackOrder />, {
    savedSwipes: [{ item: A, decision: "dislike" }],
  });
  await screen.findByText("A B C");
  expect(useUnsavedCutsStore.getState().hasUnsavedCuts).toBe(true);

  unmount();

  expect(useUnsavedCutsStore.getState().hasUnsavedCuts).toBe(false);
});

test("loads the tracks again after a failure", async () => {
  const loadTracks = vi
    .fn(() => new Response(encodeTracks(TRACKS)))
    .mockReturnValueOnce(new Response(null, { status: 500 }));
  renderSwipeSession(<TrackOrder />, {
    routes: { "/api/playlists/playlist/tracks": loadTracks },
  });

  fireEvent.click(await screen.findByRole("button", { name: "Try Again" }));

  expect(await screen.findByText("A B C")).toBeVisible();
});
