"use client";

import { Check, Shuffle, Undo } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import Page from "@/components/layout/Page";
import PillButton from "@/components/ui/buttons/PillButton";
import { Spinner } from "@/components/ui/Spinner";
import AudioPlayer from "@/features/audio/components/PreviewPlayer";
import usePreloadTrackAudio from "@/features/audio/hooks/usePreloadTrackAudio";
import usePreviewAudio from "@/features/audio/hooks/usePreviewAudio";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import ShortcutsHelp from "@/features/swipe/components/ShortcutsHelp";
import SwipeButtons from "@/features/swipe/components/SwipeButtons";
import type { SwipeCardController, SwipeDirection } from "@/features/swipe/components/SwipeCard";
import SwipeCardStack from "@/features/swipe/components/SwipeCardStack";
import SwipeProgress from "@/features/swipe/components/SwipeProgress";
import { useSwipeContext, useSwipeStore } from "@/features/swipe/provider/SwipeContext";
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
  const shortcutsEnabled = !isShortcutsModalOpen && !isSettingsOpen;
  const router = useRouter();

  const currentTrack = tracks.at(currentIndex);
  const previewAudio = usePreviewAudio(currentTrack?.external_ids.isrc);
  const hasReachedEnd = currentIndex >= tracks.length;
  const canUndoOrFinish = !isSwiping && currentIndex > 0;
  const canSwipe = !isSwiping && !hasReachedEnd;

  const handleShuffle = useCallback(() => {
    if (!hasLoadedAllTracks) return;
    shuffle(tracks.length);
    setShuffleCount((prev) => prev + 1);
  }, [hasLoadedAllTracks, shuffle, tracks.length]);

  const triggerSwipe = useCallback(
    (direction: SwipeDirection) => {
      if (!currentSwipeCardRef.current || !canSwipe) return;
      setIsSwiping(true);
      currentSwipeCardRef.current.swipe(direction);
    },
    [canSwipe]
  );

  const handleSwipeEnd = (direction: SwipeDirection) => {
    if (!currentTrack || hasReachedEnd) return;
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
      undo: undoSwipe,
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
    <Page className="items-center h-full w-screen gap-3 sm:gap-4 px-4 py-2 sm:py-6 overflow-x-hidden overflow-y-auto phone-landscape:grid phone-landscape:grid-cols-[auto_1fr_auto] phone-landscape:grid-rows-[1fr_auto] phone-landscape:gap-2 phone-landscape:py-2">
      <SwipeProgress
        className="w-full max-w-3xl phone-landscape:fixed phone-landscape:top-3 phone-landscape:inset-x-0 phone-landscape:mx-auto phone-landscape:max-w-60"
        swipes={swipes}
        total={playlist.tracks.total}
      />
      <div className="flex-1 flex flex-col w-full items-center justify-center gap-4 sm:gap-6 shrink-0 phone-landscape:contents">
        <div className="flex-1 flex w-full min-h-56 max-h-78 sm:max-h-86 lg:max-h-98 items-center justify-center @container-size phone-landscape:col-start-2 phone-landscape:row-span-2 phone-landscape:row-start-1 phone-landscape:h-full phone-landscape:min-h-0 phone-landscape:max-h-none">
          {!hasReachedEnd ? (
            <SwipeCardStack
              topCardRef={currentSwipeCardRef}
              tracks={tracks.slice(currentIndex, currentIndex + MAX_CARD_STACK_HEIGHT)}
              canSwipe={canSwipe}
              onSwipeStart={() => setIsSwiping(true)}
              onSwipeEnd={handleSwipeEnd}
            />
          ) : (
            <p className="text-center">
              <span className="block">You've reached the end!</span>
              <span className="block text-muted">
                Press <Undo className="inline-block" /> to rewind or{" "}
                <Check className="inline-block" /> to finish.
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-col items-center gap-3 phone-landscape:contents">
          <SwipeButtons
            splitInLandscape
            onUndo={undoSwipe}
            onDislike={() => triggerSwipe("left")}
            onLike={() => triggerSwipe("right")}
            onFinish={() => router.push(`/playlists/${playlist.id}/swipe/review`)}
            canUndo={canUndoOrFinish}
            canFinish={canUndoOrFinish}
            canSwipe={canSwipe}
          />
          <div className="relative flex justify-center items-center gap-2 phone-landscape:col-start-1 phone-landscape:row-start-1 phone-landscape:self-end">
            <PillButton
              icon={
                hasLoadedAllTracks ? (
                  <Shuffle className="size-3.5 shrink-0 phone-landscape:size-5" />
                ) : (
                  <Spinner size="xs" />
                )
              }
              onClick={handleShuffle}
              disabled={!hasLoadedAllTracks}
              shortcut={{ key: "shuffle", triggers: shuffleCount }}
              shouldPulseWhenDisabled
              className="phone-landscape:size-14 phone-landscape:justify-center phone-landscape:border-2"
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
          </div>
        </div>
      </div>
      <AudioPlayer
        audio={previewAudio.data}
        isLoading={previewAudio.isLoading}
        isError={previewAudio.isError}
        className="w-full max-w-3xl phone-landscape:col-start-3 phone-landscape:row-start-1 phone-landscape:self-end phone-landscape:justify-center"
        shortcutsEnabled={shortcutsEnabled}
      />
    </Page>
  );
};

export default SwipeSongsPage;
