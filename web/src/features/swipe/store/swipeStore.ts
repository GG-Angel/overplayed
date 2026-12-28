import { createStore } from "zustand/vanilla";
import type { SwipesFormOptions, TrackResponse } from "@/api/generated/model";
import { shuffleArray } from "@/lib/utils";

export type Swipe = {
  item: TrackResponse;
  decision: "like" | "dislike";
};

type SwipeSession = {
  swipes: Swipe[];
  options: SwipesFormOptions;
  shuffledIndices: number[];
};

type SwipeActions = {
  recordSwipe: (swipe: Swipe) => void;
  undoSwipe: () => void;
  keepTrack: (uri: string) => void;
  shuffle: (trackCount: number) => void;
  toggleBackup: () => void;
  toggleRemoveFromLikes: () => void;
  clearSwipes: () => void;
};

export type SwipeState = SwipeSession & SwipeActions;

const DEFAULT_OPTIONS: SwipesFormOptions = {
  backup_enabled: true,
  remove_from_likes: false,
};

const shuffleUnswiped = ({ swipes, shuffledIndices }: SwipeSession, trackCount: number) => {
  const indices = Array.from({ length: trackCount }, (_, i) => shuffledIndices[i] ?? i);
  const swiped = indices.slice(0, swipes.length);
  const unswiped = indices.slice(swipes.length);

  return [...swiped, ...shuffleArray(unswiped)];
};

export const createSwipeStore = (initialSwipes: Swipe[]) =>
  createStore<SwipeState>()((set) => ({
    swipes: initialSwipes,
    options: DEFAULT_OPTIONS,
    shuffledIndices: [],

    recordSwipe: (swipe) => set((state) => ({ swipes: [...state.swipes, swipe] })),

    undoSwipe: () => set((state) => ({ swipes: state.swipes.slice(0, -1) })),

    keepTrack: (uri) =>
      set((state) => ({
        swipes: state.swipes.map((swipe) =>
          swipe.item.uri === uri ? { ...swipe, decision: "like" } : swipe
        ),
      })),

    shuffle: (trackCount) =>
      set((state) => ({ shuffledIndices: shuffleUnswiped(state, trackCount) })),

    toggleBackup: () =>
      set(({ options }) => ({
        options: { ...options, backup_enabled: !options.backup_enabled },
      })),

    toggleRemoveFromLikes: () =>
      set(({ options }) => ({
        options: { ...options, remove_from_likes: !options.remove_from_likes },
      })),

    clearSwipes: () => set({ swipes: [] }),
  }));

const getTracksByDecision = (swipes: Swipe[], decision: Swipe["decision"]) =>
  swipes.filter((swipe) => swipe.decision === decision).map((swipe) => swipe.item);

export const splitSwipes = (swipes: Swipe[]) => ({
  likes: getTracksByDecision(swipes, "like"),
  dislikes: getTracksByDecision(swipes, "dislike"),
});

export const hasUnsavedCuts = ({ swipes }: SwipeState) =>
  swipes.some((swipe) => swipe.decision === "dislike");
