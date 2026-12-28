"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Home, Play, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SwipedTrackForm, TrackResponse } from "@/api/generated/model";
import {
  getGetPlaylistQueryKey,
  getListPlaylistsQueryKey,
  useSubmitSwipes,
} from "@/api/generated/playlists";
import Page from "@/components/layout/Page";
import MessageState from "@/components/states/MessageState";
import Button from "@/components/ui/buttons/Button";
import { Spinner } from "@/components/ui/Spinner";
import CutList from "@/features/swipe/components/CutList";
import ReviewOption from "@/features/swipe/components/ReviewOption";
import TracksRemoved from "@/features/swipe/components/TracksRemoved";
import { useSwipeContext, useSwipeStore } from "@/features/swipe/provider/SwipeContext";
import { type Swipe, splitSwipes } from "@/features/swipe/store/swipeStore";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import useConfetti from "@/hooks/useConfetti";
import useDebouncedStorage from "@/hooks/useDebouncedStorage";
import { KAOMOJIS, LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { storageKeys } from "@/lib/storage";
import { formatCount, pluralize } from "@/lib/utils";

const toSwipedTrackForm = ({ item, decision }: Swipe): SwipedTrackForm => ({
  uri: item.uri,
  name: item.name,
  artist: item.artists[0].name,
  cover_url: item.album.images[0]?.url ?? null,
  duration_ms: item.duration_ms,
  release_year: Number.parseInt(item.album.release_date, 10) || null,
  was_cut: decision === "dislike",
});

const ReviewSwipesPage = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const leave = useUnsavedCutsStore((state) => state.leave);
  const { playlist } = useSwipeContext();
  const swipes = useSwipeStore((state) => state.swipes);
  const options = useSwipeStore((state) => state.options);
  const keepTrack = useSwipeStore((state) => state.keepTrack);
  const toggleBackup = useSwipeStore((state) => state.toggleBackup);
  const toggleRemoveFromLikes = useSwipeStore((state) => state.toggleRemoveFromLikes);
  const clearSwipes = useSwipeStore((state) => state.clearSwipes);
  const { likes, dislikes } = splitSwipes(swipes);
  const [removedTracks, setRemovedTracks] = useState<TrackResponse[]>([]);
  const submission = useSubmitSwipes({
    mutation: {
      onSuccess: () => {
        setRemovedTracks(dislikes);
        clearSwipes();
        // avoid immediate refetch to maintain pre-submission playlist info
        return queryClient.invalidateQueries({
          queryKey: getListPlaylistsQueryKey(),
          refetchType: "none",
        });
      },
    },
  });

  useEffect(() => {
    if (!submission.isSuccess) return;
    return () => {
      queryClient.resetQueries({ queryKey: getGetPlaylistQueryKey(playlist.id) });
    };
  }, [submission.isSuccess, queryClient, playlist.id]);

  const navigateHome = () => leave(() => router.replace("/"));
  const navigateToSwipe = () => router.push(`/playlists/${playlist.id}/swipe`);
  const submit = () =>
    submission.mutate({
      playlistId: playlist.id,
      data: {
        submission_id: crypto.randomUUID(),
        options,
        swipes: swipes.map(toSwipedTrackForm),
      },
    });

  useDebouncedStorage(
    sessionStorage,
    storageKeys.swipes(playlist.id, playlist.snapshot_id),
    swipes
  );

  useConfetti({ enabled: swipes.length > 0 && dislikes.length === 0 });

  if (submission.isSuccess) {
    return (
      <TracksRemoved
        tracks={removedTracks}
        playlistTotal={playlist.tracks.total}
        backupPlaylist={submission.data.backup_playlist}
        onReturnHome={navigateHome}
      />
    );
  }

  if (submission.isPending) {
    return (
      <MessageState
        kaomoji={KAOMOJIS.working}
        title="Submitting to Spotify"
        tone="positive"
        subtitle={
          <div className="flex justify-center items-center gap-2 mt-2">
            <Spinner size="sm" />
            <p className="text-muted">Please wait.</p>
          </div>
        }
      />
    );
  }

  if (submission.isError) {
    return (
      <MessageState
        kaomoji={KAOMOJIS.stressed}
        title="Submission Failed"
        tone="negative"
        subtitle={
          <>
            <p>A submission step failed.</p>
            <p className="text-sm text-muted">Try again.</p>
          </>
        }
        actions={[
          { label: "Return Home", icon: Home, variant: "secondary", onClick: navigateHome },
          {
            label: "Try Again",
            icon: RotateCcw,
            variant: "primary",
            onClick: () => submission.mutate(submission.variables),
          },
        ]}
      />
    );
  }

  if (swipes.length === 0) {
    return (
      <MessageState
        kaomoji={KAOMOJIS.uncertain}
        title="No Tracks Swiped"
        subtitle={<p>You did not swipe any tracks.</p>}
        actions={[
          { label: "Return Home", icon: Home, variant: "secondary", onClick: navigateHome },
          { label: "Swipe Tracks", icon: Play, variant: "primary", onClick: navigateToSwipe },
        ]}
      />
    );
  }

  if (dislikes.length === 0) {
    return (
      <MessageState
        kaomoji={KAOMOJIS.proud}
        title="Nothing to Remove!"
        tone="positive"
        subtitle={
          <>
            <p>You kept all tracks. Your playlist did not change.</p>
            <p className="text-sm text-muted">(your playlist must be really good)</p>
          </>
        }
        actions={[
          { label: "Keep Swiping", icon: Undo2, variant: "secondary", onClick: navigateToSwipe },
          { label: "Return Home", icon: Home, variant: "primary", onClick: navigateHome },
        ]}
      />
    );
  }

  const songCount = formatCount(dislikes.length);

  return (
    <Page width="4xl" gap="lg" className="lg:flex-1 lg:justify-center pt-2 pb-8 lg:pb-14">
      <div className="flex flex-col gap-2 text-center">
        <h1>
          Remove {songCount} {pluralize("song", dislikes.length)}?
        </h1>
        {likes.length > 0 && (
          <p className="text-muted">
            You keep {formatCount(likes.length)} {pluralize("song", likes.length)}.
          </p>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_20rem] items-start gap-8">
        <CutList tracks={dislikes} onKeep={keepTrack} />
        <div className="flex flex-col gap-5">
          <ReviewOption
            title="Back up removed songs?"
            enabled={options.backup_enabled}
            onToggle={toggleBackup}
            whenEnabled="Save removed songs to a new playlist."
            whenDisabled="You cannot recover the removed songs."
            warnWhen="disabled"
          />
          {playlist.id !== LIKED_SONGS_PLAYLIST_ID && (
            <ReviewOption
              title="Remove from liked songs?"
              enabled={options.remove_from_likes}
              onToggle={toggleRemoveFromLikes}
              whenEnabled="Remove songs from the playlist and from your liked songs."
              whenDisabled="Remove songs from the playlist only."
              warnWhen="enabled"
            />
          )}
          <div className="flex flex-col gap-3 mt-2">
            <Button icon={Trash2} variant="destructive" size="lg" onClick={submit}>
              Remove {songCount} {pluralize("Song", dislikes.length)}
            </Button>
            <Button icon={Undo2} variant="secondary" size="lg" onClick={navigateToSwipe}>
              Keep Swiping
            </Button>
          </div>
        </div>
      </div>
    </Page>
  );
};

export default ReviewSwipesPage;
