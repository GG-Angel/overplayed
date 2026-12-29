import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useRef } from "react";
import WaveSurfer from "wavesurfer.js";
import Hover from "wavesurfer.js/plugins/hover";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import { cn } from "@/lib/utils";
import useWaveformStyle from "../hooks/useWaveformStyle";
import { WAVEFORM_OPTIONS } from "../waveformOptions";

export interface WaveformHandler {
  playPause: () => Promise<void> | undefined;
  isPlaying: () => boolean;
  skipForward: () => void;
  skipBackward: () => void;
}

interface WaveformProps {
  audio: Blob | null | undefined;
  waveformRef: Ref<WaveformHandler>;
  volume?: number;
  className?: string;
  onPlay?: () => void;
  onPause?: () => void;
  onReady?: () => void;
}

const Waveform = ({
  audio,
  waveformRef,
  volume = 1,
  className,
  onPlay,
  onPause,
  onReady,
}: WaveformProps) => {
  const ws = useRef<WaveSurfer | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const handlePlay = useEffectEvent(() => onPlay?.());
  const handlePause = useEffectEvent(() => onPause?.());
  const handleReady = useEffectEvent(() => onReady?.());

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    ws.current = WaveSurfer.create({
      ...WAVEFORM_OPTIONS,
      container: containerRef.current,
      dragToSeek: { seekOnDragEnd: true },
      plugins: [
        Hover.create({
          lineColor: "white",
          labelColor: "white",
          labelBackground: "black",
        }),
      ],
    });

    ws.current.on("ready", () => handleReady());
    ws.current.on("play", () => handlePlay());
    ws.current.on("pause", () => handlePause());
    ws.current.on("finish", () => ws.current?.play());

    return () => ws.current?.destroy();
  }, []);

  const styleClassName = useWaveformStyle(ws);

  // update volume
  useEffect(() => {
    ws.current?.setVolume(volume);
  }, [volume]);

  // load audio when the track changes
  useEffect(() => {
    if (!ws.current) {
      return;
    }

    if (!audio) {
      ws.current.pause();
      return;
    }
    void ws.current.loadBlob(audio);
    if (useSettingsStore.getState().isAutoplayEnabled) {
      ws.current.play().catch(() => undefined);
    }
  }, [audio]);

  useImperativeHandle(waveformRef, () => {
    const skip = (seconds: number) => {
      if (!ws.current) {
        return;
      }
      const duration = ws.current.getDuration();
      if (!duration) {
        return;
      }
      ws.current.setTime((ws.current.getCurrentTime() + seconds + duration) % duration);
    };

    return {
      playPause: () => ws.current?.playPause(),
      isPlaying: () => ws.current?.isPlaying() ?? false,
      skipForward: () => skip(5),
      skipBackward: () => skip(-5),
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn("[&>div::part(scroll)]:overflow-clip", styleClassName, className)}
    />
  );
};

export default Waveform;
