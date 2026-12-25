import { createStore } from "zustand/vanilla";
import type { SwipesFormOptions, TrackResponse } from "@/api/generated/model";
import { shuffleArray } from "@/lib/utils";

export type Swipe = {
  item: TrackResponse;
  decision: "like" | "dislike";
};

export type SwipeState = {
  swipes: Swipe[];
  options: SwipesFormOptions;
  shuffledIndices: number[];
  hasSubmitted: boolean;
  recordSwipe: (swipe: Swipe) => void;
  undoSwipe: () => void;
  shuffle: (trackCount: number) => void;
  toggleBackup: () => void;
  toggleRemoveFromLikes: () => void;
  markSubmitted: () => void;
};

export const createSwipeStore = (initialSwipes: Swipe[]) =>
  createStore<SwipeState>()((set) => ({
    swipes: initialSwipes,
    options: { backup_enabled: true, remove_from_likes: false },
    shuffledIndices: [],
    hasSubmitted: false,
    recordSwipe: (swipe) => set(({ swipes }) => ({ swipes: [...swipes, swipe] })),
    undoSwipe: () => set(({ swipes }) => ({ swipes: swipes.slice(0, -1) })),
    shuffle: (trackCount) =>
      set(({ swipes, shuffledIndices }) => {
        const indices = [...shuffledIndices];
        for (let i = indices.length; i < trackCount; i++) indices.push(i);
        return {
          shuffledIndices: [
            ...indices.slice(0, swipes.length),
            ...shuffleArray(indices.slice(swipes.length)),
          ],
        };
      }),
    toggleBackup: () =>
      set(({ options }) => ({
        options: { ...options, backup_enabled: !options.backup_enabled },
      })),
    toggleRemoveFromLikes: () =>
      set(({ options }) => ({
        options: { ...options, remove_from_likes: !options.remove_from_likes },
      })),
    markSubmitted: () => set({ hasSubmitted: true }),
  }));

export const splitSwipes = (swipes: Swipe[]) => {
  const likes: TrackResponse[] = [];
  const dislikes: TrackResponse[] = [];
  for (const { item, decision } of swipes) {
    (decision === "like" ? likes : dislikes).push(item);
  }
  return { likes, dislikes };
};

export const hasUnsavedCuts = ({ swipes, hasSubmitted }: SwipeState) =>
  !hasSubmitted && swipes.some((swipe) => swipe.decision === "dislike");
