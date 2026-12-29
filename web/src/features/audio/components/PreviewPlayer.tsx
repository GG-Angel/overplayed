import { Pause, Play } from "lucide-react";
import { lazy, useCallback, useRef, useState } from "react";
import IconButton from "@/components/ui/buttons/IconButton";
import Card from "@/components/ui/cards/Card";
import Skeleton from "@/components/ui/Skeleton";
import useDebouncedStorage from "@/hooks/useDebouncedStorage";
import useKeyboardShortcuts from "@/hooks/useKeyboardShortcuts";
import { PREVIEW_SHORTCUTS } from "@/lib/shortcuts";
import { loadFromStorage, storageKeys } from "@/lib/storage";
import { cn } from "@/lib/utils";
import VolumeControl from "./VolumeControl";
import type { WaveformHandler } from "./Waveform";

const Waveform = lazy(() => import("./Waveform"));

interface PreviewPlayerProps {
  audio: Blob | null | undefined;
  isLoading: boolean;
  isError: boolean;
  className?: string;
  shortcutsEnabled?: boolean;
}

const DEFAULT_VOLUME = 0.3;

const AudioPlayer = ({
  audio,
  isLoading,
  isError,
  className,
  shortcutsEnabled = true,
}: PreviewPlayerProps) => {
  const [drawnAudio, setDrawnAudio] = useState<Blob | null>();
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(() =>
    window.matchMedia("(pointer: coarse) and ((width < 48rem) or (height < 30rem))").matches
      ? 1
      : loadFromStorage(localStorage, storageKeys.volume, DEFAULT_VOLUME)
  );
  const [muteCount, setMuteCount] = useState(0);
  const volumeBeforeMuteRef = useRef(DEFAULT_VOLUME);
  const waveformRef = useRef<WaveformHandler | null>(null);
  const isDrawn = Boolean(audio) && audio === drawnAudio;

  let message: string | undefined;
  if (isError) {
    message = "failed to load preview :(";
  } else if (!isLoading && !audio) {
    message = "no preview :(";
  }

  // persist volume settings
  useDebouncedStorage(localStorage, storageKeys.volume, volume);

  const handlePlay = useCallback(() => {
    setIsPlaying(true);
  }, []);

  const handlePause = useCallback(() => setIsPlaying(false), []);

  const handlePlayPause = useCallback(() => {
    const waveform = waveformRef.current;
    if (!waveform || !audio) {
      return;
    }

    setIsPlaying(!waveform.isPlaying());
    waveform.playPause()?.catch(() => setIsPlaying(false));
  }, [audio]);

  const handleVolumeToggle = useCallback(() => {
    if (volume > 0) {
      volumeBeforeMuteRef.current = volume;
    }
    setVolume(volume > 0 ? 0 : volumeBeforeMuteRef.current);
  }, [volume]);

  // handle spacebar keydown to play/pause + mute/unmute the audio
  useKeyboardShortcuts(
    PREVIEW_SHORTCUTS,
    {
      playPause: handlePlayPause,
      mute: useCallback(() => {
        handleVolumeToggle();
        setMuteCount((prev) => prev + 1); // flashes volume button
      }, [handleVolumeToggle]),
      skipForward: useCallback(() => waveformRef.current?.skipForward(), []),
      skipBackward: useCallback(() => waveformRef.current?.skipBackward(), []),
    },
    shortcutsEnabled
  );

  return (
    <Card
      padding="sm"
      className={cn(
        "phone-landscape:border-0 phone-landscape:bg-transparent phone-landscape:p-0 phone-landscape:shadow-none flex items-center gap-3 overflow-visible py-2",
        className
      )}
    >
      <IconButton
        size="xs"
        className="phone-landscape:p-4.5"
        icon={isPlaying && audio ? Pause : Play}
        disabled={!isPlaying && !audio}
        onClick={handlePlayPause}
        aria-label={isPlaying && audio ? "Pause" : "Play"}
      />
      <div className="phone-landscape:hidden relative flex-1 self-stretch">
        <Waveform
          audio={audio}
          waveformRef={waveformRef}
          volume={volume}
          onPlay={handlePlay}
          onPause={handlePause}
          onReady={() => setDrawnAudio(audio)}
          className={cn("absolute inset-0 min-w-1", !isDrawn && "invisible")}
        />
        {!isDrawn &&
          (message ? (
            <p className="bg-card-border text-muted absolute inset-0 grid place-items-center rounded-lg">
              {message}
            </p>
          ) : (
            <Skeleton className="bg-card-border absolute inset-0" />
          ))}
      </div>
      <VolumeControl
        volume={volume}
        onVolumeChange={setVolume}
        onMuteToggle={handleVolumeToggle}
        muteCount={muteCount}
      />
    </Card>
  );
};

export default AudioPlayer;
