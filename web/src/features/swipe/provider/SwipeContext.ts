import { createContext, useContext } from "react";
import { type StoreApi, useStore } from "zustand";
import type { PlaylistResponse, TrackResponse } from "@/api/generated/model";
import type { SwipeState } from "../store/swipeStore";

export interface SwipeContextValues {
  store: StoreApi<SwipeState>;
  playlist: PlaylistResponse;
  tracks: TrackResponse[];
  tracksLoaded: number;
  hasLoadedAllTracks: boolean;
}

export const SwipeContext = createContext<SwipeContextValues | null>(null);

export const useSwipeContext = (): SwipeContextValues => {
  const context = useContext(SwipeContext);
  if (!context) {
    throw new Error("useSwipeContext must be used inside a SwipeProvider");
  }
  return context;
};

export const useSwipeStore = <T>(selector: (state: SwipeState) => T): T =>
  useStore(useSwipeContext().store, selector);
