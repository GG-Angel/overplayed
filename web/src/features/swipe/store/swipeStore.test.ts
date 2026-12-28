import { expect, test } from "vitest";
import type { TrackResponse } from "@/api/generated/model";
import { createSwipeStore, hasUnsavedCuts, type Swipe, splitSwipes } from "./swipeStore";

const OPTIONS = { backup_enabled: true, remove_from_likes: false };

const buildSwipe = (id: string, decision: Swipe["decision"]): Swipe => ({
  item: { id, uri: id } as TrackResponse,
  decision,
});

test("starts from the saved swipes and options", () => {
  const savedSwipes = [buildSwipe("a", "like"), buildSwipe("b", "dislike")];

  const { swipes, options } = createSwipeStore(savedSwipes, OPTIONS).getState();

  expect(swipes).toEqual(savedSwipes);
  expect(options).toEqual(OPTIONS);
});

test("records and undoes swipes", () => {
  const store = createSwipeStore([], OPTIONS);
  const first = buildSwipe("a", "like");
  store.getState().recordSwipe(first);
  store.getState().recordSwipe(buildSwipe("b", "dislike"));

  store.getState().undoSwipe();

  expect(store.getState().swipes).toEqual([first]);
});

test("keeps a track that was cut", () => {
  const store = createSwipeStore([buildSwipe("a", "dislike"), buildSwipe("b", "dislike")], OPTIONS);

  store.getState().keepTrack("a");

  expect(store.getState().swipes).toEqual([buildSwipe("a", "like"), buildSwipe("b", "dislike")]);
});

test("splits swipes by decision", () => {
  const swipes = [
    buildSwipe("a", "like"),
    buildSwipe("b", "dislike"),
    buildSwipe("c", "like"),
    buildSwipe("d", "dislike"),
  ];

  const { likes, dislikes } = splitSwipes(swipes);

  expect(likes.map((track) => track.id)).toEqual(["a", "c"]);
  expect(dislikes.map((track) => track.id)).toEqual(["b", "d"]);
});

test("shuffles only the tracks not swiped yet", () => {
  const store = createSwipeStore([], OPTIONS);
  store.getState().shuffle(6);
  store.getState().recordSwipe(buildSwipe("a", "like"));
  store.getState().recordSwipe(buildSwipe("b", "dislike"));
  const swipedIndices = store.getState().shuffledIndices.slice(0, 2);

  store.getState().shuffle(6);

  const { shuffledIndices } = store.getState();
  expect(shuffledIndices.slice(0, 2)).toEqual(swipedIndices);
  expect(shuffledIndices.toSorted()).toEqual([0, 1, 2, 3, 4, 5]);
});

test("has unsaved cuts until they are cleared", () => {
  const store = createSwipeStore([], OPTIONS);
  store.getState().recordSwipe(buildSwipe("a", "like"));
  expect(hasUnsavedCuts(store.getState())).toBe(false);

  store.getState().recordSwipe(buildSwipe("b", "dislike"));
  expect(hasUnsavedCuts(store.getState())).toBe(true);

  store.getState().clearSwipes();
  expect(hasUnsavedCuts(store.getState())).toBe(false);
});
