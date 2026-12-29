import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import LeaveDialog from "@/features/swipe/components/LeaveDialog";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import { encodeTracks, renderSwipeSession, TRACKS } from "@/features/swipe/test/swipeSession";
import SwipeSongsPage from "./SwipeSongsPage";

vi.mock("next/navigation", () => ({
  useParams: () => ({ playlistId: "playlist" }),
  useRouter: () => ({}),
}));
vi.mock("@/features/audio/components/PreviewPlayer", () => ({ default: () => null }));

const [A, B] = TRACKS;

const getButton = (name: string) => screen.getByRole("button", { name });
const pressKey = (key: string) => fireEvent.keyDown(window, { key });
const waitForSwipeEnd = () => waitFor(() => expect(getButton("Undo")).toBeEnabled());

const swipe = async (key: "ArrowLeft" | "ArrowRight") => {
  pressKey(key);
  expect(getButton("Undo")).toBeDisabled();
  await waitForSwipeEnd();
};

const getRecentSwipes = () =>
  within(screen.getByRole("list", { name: "Recent swipes" }))
    .getAllByRole("img")
    .map((image) => image.getAttribute("alt"));

const renderLoadedPage = async () => {
  renderSwipeSession(
    <>
      <SwipeSongsPage />
      <LeaveDialog />
    </>
  );
  await screen.findByRole("button", { name: "Shuffle" });
};

test("the undo shortcut takes back the last swipe", async () => {
  await renderLoadedPage();
  await swipe("ArrowRight");
  await swipe("ArrowLeft");

  pressKey("ArrowUp");

  expect(getRecentSwipes()).toEqual(["A, liked"]);
});

test("the undo shortcut waits for the card to leave", async () => {
  await renderLoadedPage();
  await swipe("ArrowRight");

  pressKey("ArrowLeft");
  pressKey("ArrowUp");
  await waitForSwipeEnd();

  expect(getRecentSwipes()).toEqual(["A, liked", "B, disliked"]);
});

test("shuffling while a card leaves does not skip or repeat tracks", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  await renderLoadedPage();

  pressKey("ArrowRight");
  pressKey("s");
  await waitForSwipeEnd();
  await swipe("ArrowRight");
  await swipe("ArrowRight");

  expect(getRecentSwipes()).toEqual(["A, liked", "B, liked", "C, liked"]);
});

test("swipe shortcuts are off while the leave dialog is open", async () => {
  await renderLoadedPage();
  await swipe("ArrowLeft");
  act(() => useUnsavedCutsStore.getState().leave(() => undefined));

  pressKey("ArrowRight");
  expect(getButton("Undo")).toBeEnabled();

  fireEvent.click(getButton("Stay"));
  await swipe("ArrowRight");
});

test("waits for more tracks when every loaded track is swiped", async () => {
  let sendTrack = (_track: typeof A): void => undefined;
  const body = new ReadableStream({
    start: (controller) => {
      sendTrack = (track) => controller.enqueue(new TextEncoder().encode(encodeTracks([track])));
    },
  });
  renderSwipeSession(<SwipeSongsPage />, {
    savedSwipes: [{ item: A, decision: "like" }],
    routes: { "/api/playlists/playlist/tracks": () => new Response(body) },
  });

  sendTrack(A);
  expect(await screen.findByRole("button", { name: "Keep" })).toHaveAttribute(
    "aria-disabled",
    "true"
  );
  expect(screen.queryByText("You've reached the end!")).not.toBeInTheDocument();

  sendTrack(B);
  await waitFor(() => expect(getButton("Keep")).toHaveAttribute("aria-disabled", "false"));
});
