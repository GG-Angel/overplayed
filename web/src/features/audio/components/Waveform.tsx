import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import WaveSurfer from "wavesurfer.js";

export type WaveformHandler = {
  play: () => void;
  pause: () => void;
  playPause: () => Promise<void> | undefined;
  isPlaying: () => boolean;
  skipForward: () => void;
  skipBackward: () => void;
};

const FALLBACK_HEIGHT = 40;

/**
 * Playback rejects with `AbortError` when the media is torn down on unmount,
 * and with `NotAllowedError` when the browser blocks autoplay before the user
 * has interacted with the page. Neither is a failure worth reporting.
 */
const ignoreExpectedErrors = (error: unknown) => {
  if (error instanceof DOMException && ["AbortError", "NotAllowedError"].includes(error.name))
    return;
  console.error("Waveform playback failed:", error);
};

/**
 * Tears down the media element the way `Player.destroy()` should: dropping the
 * `src` attribute rather than assigning `""`, which resolves to the page URL
 * and makes the browser log an invalid-URI failure.
 */
const releaseMedia = (media: HTMLAudioElement) => {
  const src = media.currentSrc || media.src;
  if (src.startsWith("blob:")) URL.revokeObjectURL(src);
  media.removeAttribute("src");
  media.load();
};

type WaveformProps = {
  audio: Blob | null | undefined;
  waveformRef: Ref<WaveformHandler>;
  volume?: number;
  className?: string;
  onPlay?: () => void;
  onPause?: () => void;
  onReady?: () => void;
};

const Waveform = ({
  audio,
  waveformRef,
  volume = 1,
  className,
  onPlay,
  onPause,
  onReady,
}: WaveformProps) => {
  const ws = useRef<WaveSurfer>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onPlay, onPause, onReady });
  const volumeRef = useRef(volume);

  useEffect(() => {
    callbacks.current = { onPlay, onPause, onReady };
  }, [onPlay, onPause, onReady]);

  useEffect(() => {
    if (!containerRef.current) return;

    const media = document.createElement("audio");
    media.preload = "auto";

    ws.current = WaveSurfer.create({
      container: containerRef.current,
      media,
      waveColor: "gray",
      progressColor: "#1ed760",
      height: containerRef.current.clientHeight || FALLBACK_HEIGHT,
      barWidth: 1,
      barGap: 2,
      barRadius: 1,
      normalize: true,
      dragToSeek: true,
    });

    ws.current.setVolume(volumeRef.current);

    const unsubs = [
      ws.current.on("ready", () => {
        ws.current?.setVolume(volumeRef.current);
        ws.current?.play().catch(ignoreExpectedErrors);
        callbacks.current.onReady?.();
      }),
      ws.current.on("finish", () => {
        ws.current?.seekTo(0);
        ws.current?.play().catch(ignoreExpectedErrors);
      }),
      ws.current.on("play", () => callbacks.current.onPlay?.()),
      ws.current.on("pause", () => callbacks.current.onPause?.()),
    ];

    return () => {
      for (const unsub of unsubs) unsub();
      ws.current?.destroy();
      releaseMedia(media);
    };
  }, []);

  // update volume
  useEffect(() => {
    volumeRef.current = volume;
    ws.current?.setVolume(volume);
  }, [volume]);

  // load audio when the track changes
  useEffect(() => {
    if (!ws.current) return;

    if (!audio) {
      ws.current.pause();
      return;
    }
    ws.current.loadBlob(audio).catch(ignoreExpectedErrors);
  }, [audio]);

  useImperativeHandle(waveformRef, () => {
    const skipPlayback = (direction: "forward" | "backward") => {
      if (!ws.current) return;
      const current = ws.current.getCurrentTime();
      const duration = ws.current.getDuration();

      const wrap = (value: number, max: number) => ((value % max) + max) % max;

      const seekPosition =
        direction === "forward"
          ? wrap(current + 5, duration) / duration
          : wrap(current - 5, duration) / duration;

      ws.current.seekTo(seekPosition);
    };

    return {
      play: () => ws.current?.play().catch(ignoreExpectedErrors),
      pause: () => ws.current?.pause(),
      playPause: () => ws.current?.playPause(),
      isPlaying: () => ws.current?.isPlaying() ?? false,
      skipForward: () => skipPlayback("forward"),
      skipBackward: () => skipPlayback("backward"),
    };
  }, []);

  return <div ref={containerRef} className={className} />;
};

export default Waveform;
