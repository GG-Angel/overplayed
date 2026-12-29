"use client";

import { useParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { useStore } from "zustand";
import type { PlaylistResponse, TrackResponse } from "@/api/generated/model";
import { useGetPlaylist, useStreamPlaylistTracks } from "@/api/generated/playlists";
import ErrorState from "@/components/states/ErrorState";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import SwipeSkeleton from "../components/SwipeSkeleton";
import { createSwipeStore, hasUnsavedCuts, type Swipe } from "../store/swipeStore";
import { useUnsavedCutsStore } from "../store/unsavedCutsStore";
import { SwipeContext } from "./SwipeContext";

interface SwipeProviderProps {
  children: ReactNode;
}

type SwipeProviderInnerProps = SwipeProviderProps & {
  playlist: PlaylistResponse;
  tracks: TrackResponse[];
  hasLoadedAllTracks: boolean;
};

const SwipeProvider = ({ children }: SwipeProviderProps) => {
  const { playlistId } = useParams<{ playlistId: string }>();
  const playlist = useGetPlaylist(playlistId);
  const tracks = useStreamPlaylistTracks(playlistId, {
    query: { structuralSharing: false, refetchOnReconnect: false },
  });

  if (playlist.isError) {
    return <ErrorState message="Failed to Load Playlist" />;
  }
  if (tracks.isError) {
    return <ErrorState message="Failed to Load Tracks" onRetry={tracks.refetch} />;
  }

  if (!playlist.isSuccess || !tracks.isSuccess) {
    return <SwipeSkeleton />;
  }

  if (tracks.data.length === 0) {
    return <ErrorState message="This Playlist is Empty" />;
  }

  return (
    <SwipeProviderInner
      playlist={playlist.data}
      tracks={tracks.data}
      hasLoadedAllTracks={!tracks.isFetching}
    >
      {children}
    </SwipeProviderInner>
  );
};

const SwipeProviderInner = ({
  children,
  playlist,
  tracks,
  hasLoadedAllTracks,
}: SwipeProviderInnerProps) => {
  const [savedSwipes] = useState(() =>
    loadFromStorage<Swipe[]>(
      sessionStorage,
      storageKeys.swipes(playlist.id, playlist.snapshot_id),
      []
    )
  );
  const [store] = useState(() =>
    createSwipeStore(savedSwipes, useSettingsStore.getState().reviewDefaults)
  );
  const shuffledIndices = useStore(store, (state) => state.shuffledIndices);
  const unsavedCuts = useStore(store, hasUnsavedCuts);
  const setHasUnsavedCuts = useUnsavedCutsStore((state) => state.setHasUnsavedCuts);

  const savedTracks = savedSwipes.map((swipe) => swipe.item);
  const savedTrackIds = new Set(savedTracks.map((track) => track.id));
  const orderedTracks = [...savedTracks, ...tracks.filter((track) => !savedTrackIds.has(track.id))];
  const shuffledTracks = [
    ...shuffledIndices.map((i) => orderedTracks[i]),
    ...orderedTracks.slice(shuffledIndices.length),
  ];

  useEffect(() => {
    setHasUnsavedCuts(unsavedCuts);
    return () => setHasUnsavedCuts(false);
  }, [unsavedCuts, setHasUnsavedCuts]);

  return (
    <SwipeContext.Provider
      value={{
        store,
        playlist,
        tracks: shuffledTracks,
        tracksLoaded: tracks.length,
        hasLoadedAllTracks,
      }}
    >
      {children}
    </SwipeContext.Provider>
  );
};

export default SwipeProvider;
