import { createContext, type Dispatch, type SetStateAction, useContext } from "react";
import type { PlaylistResponse, SwipesFormOptions, TrackResponse } from "@/api/generated/model";
import type useSwipes from "../hooks/useSwipes";
import SwipeProvider from "./SwipeProvider";

export type SwipeContextValues = {
  session: ReturnType<typeof useSwipes<TrackResponse>>;
  options: SwipesFormOptions;
  setOptions: Dispatch<SetStateAction<SwipesFormOptions>>;
  hasSubmitted: boolean;
  setHasSubmitted: Dispatch<SetStateAction<boolean>>;
  hasLoadedAllTracks: boolean;
  currentIndex: number;
  shuffle: () => void;
  playlist: PlaylistResponse;
  tracks: TrackResponse[];
  tracksLoaded: number;
};

export const SwipeContext = createContext<SwipeContextValues | null>(null);

export const useSwipeContext = (): SwipeContextValues => {
  const context = useContext(SwipeContext);
  if (!context) {
    throw new Error(`${useSwipeContext.name} must be used inside a ${SwipeProvider.name}`);
  }
  return context;
};
