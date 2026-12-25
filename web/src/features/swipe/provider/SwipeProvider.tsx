"use client";

import { useParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import type { PlaylistResponse, SwipesFormOptions, TrackResponse } from "@/api/generated/model";
import { useGetPlaylist } from "@/api/generated/playlists";
import { usePlaylistTracks } from "@/api/queries";
import ErrorState from "@/components/states/ErrorState";
import LoadingState from "@/components/states/LoadingState";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import useShuffleTracks from "../hooks/useShuffleTracks";
import useSwipes, { type Swipe } from "../hooks/useSwipes";
import { useUnsavedCutsStore } from "../store/unsavedCutsStore";
import { SwipeContext } from "./SwipeContext";

type SwipeProviderProps = {
  children: ReactNode;
};

type SwipeProviderInnerProps = SwipeProviderProps & {
  playlist: PlaylistResponse;
  tracks: TrackResponse[];
  hasLoadedAllTracks: boolean;
};

const initialOptions: SwipesFormOptions = {
  backup_enabled: true,
  remove_from_likes: false,
};

const SwipeProvider = ({ children }: SwipeProviderProps) => {
  const { playlistId } = useParams<{ playlistId: string }>();
  const playlist = useGetPlaylist(playlistId);
  const tracks = usePlaylistTracks(playlistId);

  if (playlist.isError) return <ErrorState message="Failed to Load Playlist" />;
  if (tracks.isError) return <ErrorState message="Failed to Load Tracks" />;

  if (!playlist.isSuccess) return <LoadingState message="Loading playlist..." />;
  if (!tracks.isSuccess) return <LoadingState message="Loading tracks..." />;

  if (tracks.data.length === 0) return <ErrorState message="This Playlist is Empty" />;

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
  const [options, setOptions] = useState<SwipesFormOptions>(initialOptions);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [persistedSwipes] = useState<Swipe<TrackResponse>[]>(
    loadFromStorage<Swipe<TrackResponse>[]>(
      sessionStorage,
      storageKeys.swipes(playlist.id, playlist.snapshot_id),
      []
    )
  );
  const session = useSwipes<TrackResponse>(persistedSwipes);
  const currentIndex = session.swipes.length;

  const orderedTracks = useMemo(() => {
    const persistedTracks = persistedSwipes.map((swipe) => swipe.item);
    const persistedTrackIds = new Set(persistedTracks.map((track) => track.id));
    return [...persistedTracks, ...tracks.filter((track) => !persistedTrackIds.has(track.id))];
  }, [persistedSwipes, tracks]);

  const { tracks: shuffledTracks, shuffle } = useShuffleTracks(orderedTracks, currentIndex);

  const contextValue = useMemo(
    () => ({
      session,
      options,
      setOptions,
      hasSubmitted,
      setHasSubmitted,
      shuffle,
      currentIndex,
      hasLoadedAllTracks,
      playlist,
      tracks: shuffledTracks,
      tracksLoaded: tracks.length,
    }),
    [
      session,
      options,
      hasSubmitted,
      shuffle,
      currentIndex,
      hasLoadedAllTracks,
      playlist,
      shuffledTracks,
      tracks.length,
    ]
  );

  const setHasUnsavedCuts = useUnsavedCutsStore((state) => state.setHasUnsavedCuts);
  const hasUnsavedCuts = session.dislikes.length > 0 && !hasSubmitted;

  useEffect(() => {
    setHasUnsavedCuts(hasUnsavedCuts);
    return () => setHasUnsavedCuts(false);
  }, [hasUnsavedCuts, setHasUnsavedCuts]);

  return <SwipeContext.Provider value={contextValue}>{children}</SwipeContext.Provider>;
};

export default SwipeProvider;
