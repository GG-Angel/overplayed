import { Play, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Outlet, useParams } from "react-router-dom";
import type { PlaylistResponse, SwipesFormOptions, TrackResponse } from "@/api/generated/model";
import { useGetPlaylist } from "@/api/generated/playlists";
import { usePlaylistTracks } from "@/api/queries";
import ErrorState from "@/components/states/ErrorState";
import LoadingState from "@/components/states/LoadingState";
import Button from "@/components/ui/buttons/Button";
import Modal from "@/components/ui/Modal";
import useNavBlocker from "@/hooks/useNavBlocker";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import useShuffleTracks from "../hooks/useShuffleTracks";
import useSwipes, { type Swipe } from "../hooks/useSwipes";
import { SwipeContext } from "./SwipeContext";

type SwipeProviderProps = {
  playlist: PlaylistResponse;
  tracks: TrackResponse[];
  hasLoadedAllTracks: boolean;
};

const initialOptions: SwipesFormOptions = {
  backup_enabled: true,
  remove_from_likes: false,
};

const SwipeProvider = () => {
  const { playlistId } = useParams();
  const playlist = useGetPlaylist(playlistId);
  const tracks = usePlaylistTracks(playlistId);

  if (!playlistId) return <ErrorState message="No Playlist Provided" />;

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
    />
  );
};

const SwipeProviderInner = ({ playlist, tracks, hasLoadedAllTracks }: SwipeProviderProps) => {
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

  const exitBlocker = useNavBlocker(
    session.dislikes.length > 0 && !hasSubmitted,
    `/playlists/${playlist.id}/swipe`
  );

  return (
    <SwipeContext.Provider value={contextValue}>
      <Outlet />
      {exitBlocker.state === "blocked" && (
        <Modal onClose={() => exitBlocker.reset()} className="flex flex-col gap-6 max-w-2xl">
          <div className="flex flex-col gap-2">
            <h2>Leave without submitting?</h2>
            <p className="text-muted">
              Your swipes haven't been submitted yet. If your playlist changes before you return,
              you'll lose your progress.
            </p>
          </div>
          <div className="grid grid-cols-2 lg:w-1/2 lg:self-end gap-2">
            <Button icon={Undo2} variant="secondary" onClick={() => exitBlocker.proceed()}>
              Leave
            </Button>
            <Button icon={Play} variant="primary" onClick={() => exitBlocker.reset()}>
              Stay
            </Button>
          </div>
        </Modal>
      )}
    </SwipeContext.Provider>
  );
};

export default SwipeProvider;
