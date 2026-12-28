import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import Skeleton from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import useWaveformStyle from "../hooks/useWaveformStyle";
import { WAVEFORM_OPTIONS } from "../waveformOptions";

const SAMPLE_URL =
  "https://cdn.jsdelivr.net/gh/katspaugh/wavesurfer.js@8.1.7/examples/audio/mono.mp3";

const WaveformPreview = () => {
  const [isReady, setIsReady] = useState(false);
  const ws = useRef<WaveSurfer>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    ws.current = WaveSurfer.create({
      ...WAVEFORM_OPTIONS,
      container: containerRef.current,
      url: SAMPLE_URL,
      interact: false,
    });
    ws.current.on("ready", () => {
      ws.current?.seekTo(0.4);
      setIsReady(true);
    });

    return () => ws.current?.destroy();
  }, []);

  const styleClassName = useWaveformStyle(ws);

  return (
    <>
      <div ref={containerRef} className={cn("h-full", styleClassName, !isReady && "invisible")} />
      {!isReady && <Skeleton className="absolute inset-0" />}
    </>
  );
};

export default WaveformPreview;
