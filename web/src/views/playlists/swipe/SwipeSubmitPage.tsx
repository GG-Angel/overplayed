"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Home, Play, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { SwipedTrackForm } from "@/api/generated/model";
import { getListPlaylistsQueryKey, useSubmitSwipes } from "@/api/generated/playlists";
import MessageState from "@/components/states/MessageState";
import { Spinner } from "@/components/ui/Spinner";
import DiscardPile from "@/features/swipe/components/DiscardPile";
import { useSwipeContext, useSwipeStore } from "@/features/swipe/provider/SwipeContext";
import { type Swipe, splitSwipes } from "@/features/swipe/store/swipeStore";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import useConfetti from "@/hooks/useConfetti";
import { KAOMOJIS } from "@/lib/constants";
import { removeFromStorage, storageKeys } from "@/lib/storage";
import { formatPercentage, openExternalUrl } from "@/lib/utils";

const toSwipedTrackForm = ({ item, decision }: Swipe): SwipedTrackForm => ({
  uri: item.uri,
  name: item.name,
  artist: item.artists[0].name,
  cover_url: item.album.images[0]?.url ?? null,
  duration_ms: item.duration_ms,
  release_year: Number.parseInt(item.album.release_date, 10) || null,
  was_cut: decision === "dislike",
});

const SwipeSubmitPage = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const leave = useUnsavedCutsStore((state) => state.leave);
  const { playlist } = useSwipeContext();
  const swipes = useSwipeStore((state) => state.swipes);
  const options = useSwipeStore((state) => state.options);
  const markSubmitted = useSwipeStore((state) => state.markSubmitted);
  const { dislikes } = splitSwipes(swipes);
  const [submission] = useState(() => ({
    playlistId: playlist.id,
    data: {
      submission_id: crypto.randomUUID(),
      options,
      swipes: swipes.map(toSwipedTrackForm),
    },
  }));
  const { mutate, isSuccess, isError, data } = useSubmitSwipes({
    mutation: {
      // avoid immediate refetch to maintain pre-submission playlist info
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getListPlaylistsQueryKey(),
          refetchType: "none",
        }),
    },
  });
  const submit = useCallback(() => mutate(submission), [mutate, submission]);

  // submit swipes on page load
  useEffect(() => {
    submit();
  }, [submit]);

  useConfetti({ enabled: isSuccess });

  useEffect(() => {
    if (!isSuccess) return;
    markSubmitted();
    removeFromStorage(sessionStorage, storageKeys.swipes(playlist.id, playlist.snapshot_id));
  }, [isSuccess, playlist.id, playlist.snapshot_id, markSubmitted]);

  const navigateHome = () => leave(() => router.replace("/"));
  const navigateToSwipePage = () => router.push(`/playlists/${playlist.id}/swipe`);

  if (isSuccess) {
    const backupPlaylist = data.backup_playlist;
    const dislikePercentage =
      playlist.tracks.total > 0 ? dislikes.length / playlist.tracks.total : 0;

    return (
      <>
        <DiscardPile tracks={dislikes} />
        <MessageState
          kaomoji={KAOMOJIS.proud}
          title="Tracks Removed!"
          tone="positive"
          subtitle={
            <>
              <p>
                You just cleaned out{" "}
                <span className="text-primary">{formatPercentage(dislikePercentage)}</span> of your
                playlist.
              </p>
              <p className="text-sm text-muted">(now you get to skip less)</p>
            </>
          }
          actions={[
            backupPlaylist && {
              label: "Open Backup Playlist",
              icon: ExternalLink,
              variant: "secondary",
              onClick: () => openExternalUrl(backupPlaylist.external_urls.spotify),
            },
            { label: "Return Home", icon: Home, variant: "primary", onClick: navigateHome },
          ]}
        />
      </>
    );
  }

  if (isError) {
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
          { label: "Try Again", icon: RotateCcw, variant: "primary", onClick: submit },
        ]}
      />
    );
  }

  if (dislikes.length === 0) {
    return (
      <MessageState
        kaomoji={KAOMOJIS.uncertain}
        title="Invalid Submission"
        tone="neutral"
        subtitle={<p>You haven't disliked any tracks...</p>}
        actions={[
          { label: "Return Home", icon: Home, variant: "secondary", onClick: navigateHome },
          { label: "Swipe Tracks", icon: Play, variant: "primary", onClick: navigateToSwipePage },
        ]}
      />
    );
  }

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
};

export default SwipeSubmitPage;
