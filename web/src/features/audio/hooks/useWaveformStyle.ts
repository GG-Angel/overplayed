import { type RefObject, useEffect } from "react";
import type WaveSurfer from "wavesurfer.js";
import Colorize from "wavesurfer.js/plugins/colorize";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import { WAVEFORM_COLORS } from "@/features/settings/waveformColors";

const BARS = { barWidth: 3, barGap: 2, barRadius: 3, barMinHeight: 3 };
const CONTINUOUS = { barWidth: 0, barGap: 0, barRadius: 0, barMinHeight: 0 };

const useWaveformStyle = (ws: RefObject<WaveSurfer | null>) => {
  const { colors } = WAVEFORM_COLORS[useSettingsStore((state) => state.waveformColors)];
  const isDetailed = useSettingsStore((state) => state.isWaveformDetailed);

  useEffect(() => {
    ws.current?.setOptions({
      ...(isDetailed ? CONTINUOUS : BARS),
      progressColor: colors ? "transparent" : "#1ed760",
      cursorColor: colors ? "white" : "#1ed760",
    });
    if (!colors) {
      return;
    }

    const colorize = ws.current?.registerPlugin(Colorize.create({ colors }));
    return () => colorize?.destroy();
  }, [ws, colors, isDetailed]);

  return colors && "[&>div::part(canvases)]:opacity-35";
};

export default useWaveformStyle;
