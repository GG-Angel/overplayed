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
import TrackCard from "@/components/playlist/TrackCard";
import MessageState from "@/components/states/MessageState";
import Button from "@/components/ui/buttons/Button";
import CounterCard from "@/components/ui/cards/CounterCard";
import ToggleCard from "@/components/ui/cards/ToggleCard";
import Divider from "@/components/ui/Divider";
import { Spinner } from "@/components/ui/Spinner";
import TracksRemoved from "@/features/swipe/components/TracksRemoved";
import { useSwipeContext, useSwipeStore } from "@/features/swipe/provider/SwipeContext";
import { type Swipe, splitSwipes } from "@/features/swipe/store/swipeStore";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import useConfetti from "@/hooks/useConfetti";
import { KAOMOJIS, LIKED_SONGS_PLAYLIST_ID } from "@/lib/constants";
import { removeFromStorage, storageKeys } from "@/lib/storage";
import { cn, formatCount, pluralize } from "@/lib/utils";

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
        removeFromStorage(sessionStorage, storageKeys.swipes(playlist.id, playlist.snapshot_id));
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
            <p className="text-muted">Processing changes...</p>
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
            <p>One of the submission steps failed.</p>
            <p className="text-sm text-muted">We recommend trying again.</p>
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
        subtitle={<p>You haven't swiped on any tracks...</p>}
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
            <p>You kept every track, so your playlist stays as is.</p>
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

  return (
    <Page width="4xl" className="py-2 pb-32">
      <h1 className="text-center">Review Swipes</h1>
      <div className="flex flex-col sm:flex-row gap-3">
        <CounterCard
          amount={formatCount(dislikes.length)}
          label={pluralize("Dislike", dislikes.length)}
          tone="negative"
        />
        <CounterCard
          amount={formatCount(likes.length)}
          label={pluralize("Like", likes.length)}
          tone="positive"
        />
      </div>
      <div className="flex flex-col gap-3">
        <h3>The following tracks will be removed:</h3>
        <div className="relative">
          <div
            className={cn(
              "max-h-56 sm:max-h-124 overflow-y-auto snap-y",
              dislikes.length > 5 && "pb-18"
            )}
          >
            <div className="flex flex-col space-y-3">
              {dislikes.map((track) => (
                <TrackCard
                  key={track.uri}
                  track={track}
                  orientation="horizontal"
                  className="snap-start"
                />
              ))}
            </div>
          </div>
          {dislikes.length > 5 && (
            <div className="absolute bottom-0 left-0 w-full h-18 bg-linear-to-t from-background to-transparent pointer-events-none" />
          )}
        </div>
      </div>
      <Divider />
      <div className="flex flex-col gap-3">
        <h3>Options</h3>
        <ToggleCard
          title="Back up removed tracks?"
          enabled={options.backup_enabled}
          onToggle={toggleBackup}
          whenEnabled="Saves removed tracks to a new playlist."
          whenDisabled="Removed tracks will be lost permanently."
          warnWhen="disabled"
        />
        {playlist.id !== LIKED_SONGS_PLAYLIST_ID && (
          <ToggleCard
            title="Remove from liked songs?"
            enabled={options.remove_from_likes}
            onToggle={toggleRemoveFromLikes}
            whenEnabled="Tracks will also be removed from liked songs."
            whenDisabled="Tracks will only be removed from the current playlist."
            warnWhen="enabled"
          />
        )}
      </div>
      <div className="flex flex-col *:flex-1 sm:*:flex-none xs:flex-row-reverse sm:justify-start gap-3">
        <Button icon={Trash2} variant="destructive" onClick={submit}>
          Delete Tracks
        </Button>
        <Button icon={Undo2} variant="secondary" onClick={navigateToSwipe}>
          Keep Swiping
        </Button>
      </div>
    </Page>
  );
};

export default ReviewSwipesPage;
