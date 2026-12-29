"use client";

import { Check, Shuffle, Undo } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import PillButton from "@/components/ui/buttons/PillButton";
import { Spinner } from "@/components/ui/Spinner";
import AudioPlayer from "@/features/audio/components/PreviewPlayer";
import usePreloadTrackAudio from "@/features/audio/hooks/usePreloadTrackAudio";
import usePreviewAudio from "@/features/audio/hooks/usePreviewAudio";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import ShortcutsHelp from "@/features/swipe/components/ShortcutsHelp";
import SwipeButtons from "@/features/swipe/components/SwipeButtons";
import type { SwipeCardController, SwipeDirection } from "@/features/swipe/components/SwipeCard";
import SwipeCardSkeleton from "@/features/swipe/components/SwipeCardSkeleton";
import SwipeCardStack from "@/features/swipe/components/SwipeCardStack";
import SwipePageLayout from "@/features/swipe/components/SwipePageLayout";
import SwipeProgress from "@/features/swipe/components/SwipeProgress";
import { useSwipeContext, useSwipeStore } from "@/features/swipe/provider/SwipeContext";
import { useUnsavedCutsStore } from "@/features/swipe/store/unsavedCutsStore";
import useDebouncedStorage from "@/hooks/useDebouncedStorage";
import useKeyboardShortcuts from "@/hooks/useKeyboardShortcuts";
import { SWIPE_SHORTCUTS } from "@/lib/shortcuts";
import { storageKeys } from "@/lib/storage";

const MAX_CARD_STACK_HEIGHT = 3; // maximum number of cards to display in the stack

const SwipeSongsPage = () => {
  const { playlist, tracks, tracksLoaded, hasLoadedAllTracks } = useSwipeContext();
  const swipes = useSwipeStore((state) => state.swipes);
  const recordSwipe = useSwipeStore((state) => state.recordSwipe);
  const undoSwipe = useSwipeStore((state) => state.undoSwipe);
  const shuffle = useSwipeStore((state) => state.shuffle);
  const currentIndex = swipes.length;
  usePreloadTrackAudio(tracks, currentIndex);
  const [isSwiping, setIsSwiping] = useState(false);
  const currentSwipeCardRef = useRef<SwipeCardController | null>(null);
  const [shuffleCount, setShuffleCount] = useState(0);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const isSettingsOpen = useSettingsStore((state) => state.isOpen);
  const isLeaveDialogOpen = useUnsavedCutsStore((state) => state.pendingNavigate !== null);
  const shortcutsEnabled = !isShortcutsModalOpen && !isSettingsOpen && !isLeaveDialogOpen;
  const router = useRouter();

  const currentTrack = tracks.at(currentIndex);
  const previewAudio = usePreviewAudio(currentTrack?.external_ids.isrc);
  const canUndoOrFinish = !isSwiping && currentIndex > 0;
  const canSwipe = !isSwiping && !!currentTrack;

  const handleShuffle = useCallback(() => {
    if (!hasLoadedAllTracks || isSwiping || currentSwipeCardRef.current?.isDragging()) {
      return;
    }
    shuffle(tracks.length);
    setShuffleCount((prev) => prev + 1);
  }, [hasLoadedAllTracks, isSwiping, shuffle, tracks.length]);

  const handleUndo = () => {
    if (!canUndoOrFinish || currentSwipeCardRef.current?.isDragging()) {
      return;
    }
    undoSwipe();
  };

  const triggerSwipe = useCallback(
    (direction: SwipeDirection) => {
      const card = currentSwipeCardRef.current;
      if (!card || !canSwipe || card.isDragging()) {
        return;
      }
      setIsSwiping(true);
      card.swipe(direction);
    },
    [canSwipe]
  );

  const handleSwipeEnd = (direction: SwipeDirection) => {
    if (!currentTrack) {
      return;
    }
    recordSwipe({
      item: currentTrack,
      decision: direction === "left" ? "dislike" : "like",
    });
    setIsSwiping(false);
  };

  // handle keyboard events for swiping and undoing
  useKeyboardShortcuts(
    SWIPE_SHORTCUTS,
    {
      dislike: () => triggerSwipe("left"),
      like: () => triggerSwipe("right"),
      undo: handleUndo,
      shuffle: handleShuffle,
    },
    shortcutsEnabled
  );

  // persist swipes in case the user refreshes or leaves the page
  useDebouncedStorage(
    sessionStorage,
    storageKeys.swipes(playlist.id, playlist.snapshot_id),
    swipes
  );

  return (
    <SwipePageLayout
      progress={<SwipeProgress swipes={swipes} total={playlist.tracks.total} />}
      card={
        currentTrack ? (
          <SwipeCardStack
            topCardRef={currentSwipeCardRef}
            tracks={tracks.slice(currentIndex, currentIndex + MAX_CARD_STACK_HEIGHT)}
            canSwipe={canSwipe}
            onSwipeStart={() => setIsSwiping(true)}
            onSwipeEnd={handleSwipeEnd}
          />
        ) : !hasLoadedAllTracks ? (
          <SwipeCardSkeleton />
        ) : (
          <p className="text-center">
            <span className="block">You've reached the end!</span>
            <span className="text-muted block">
              Press <Undo className="inline-block" /> to rewind or{" "}
              <Check className="inline-block" /> to finish.
            </span>
          </p>
        )
      }
      buttons={
        <SwipeButtons
          splitInLandscape
          onUndo={handleUndo}
          onDislike={() => triggerSwipe("left")}
          onLike={() => triggerSwipe("right")}
          onFinish={() => router.push(`/playlists/${playlist.id}/swipe/review`)}
          canUndo={canUndoOrFinish}
          canFinish={canUndoOrFinish}
          canSwipe={canSwipe}
        />
      }
      actions={
        <>
          <PillButton
            icon={
              hasLoadedAllTracks ? (
                <Shuffle className="phone-landscape:size-5 size-3.5 shrink-0" />
              ) : (
                <Spinner size="xs" />
              )
            }
            onClick={handleShuffle}
            disabled={!hasLoadedAllTracks}
            shortcut={{ key: "shuffle", triggers: shuffleCount }}
            shouldPulseWhenDisabled
            className="phone-landscape:size-14 phone-landscape:justify-center"
          >
            <span className="phone-landscape:sr-only">
              {hasLoadedAllTracks ? "Shuffle" : `${tracksLoaded} / ${playlist.tracks.total}`}
            </span>
          </PillButton>
          <ShortcutsHelp
            open={isShortcutsModalOpen}
            onOpen={() => setIsShortcutsModalOpen(true)}
            onClose={() => setIsShortcutsModalOpen(false)}
          />
        </>
      }
      player={
        <AudioPlayer
          audio={previewAudio.data}
          isLoading={previewAudio.isLoading}
          isError={previewAudio.isError}
          className="phone-landscape:justify-center"
          shortcutsEnabled={shortcutsEnabled}
        />
      }
    />
  );
};

export default SwipeSongsPage;
