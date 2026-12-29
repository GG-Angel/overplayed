import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SwipesFormOptions } from "@/api/generated/model";
import { storageKeys } from "@/lib/storage";
import type { WaveformColors } from "../waveformColors";

interface SettingsState {
  isAutoplayEnabled: boolean;
  waveformColors: WaveformColors;
  isWaveformDetailed: boolean;
  reviewDefaults: SwipesFormOptions;
  isOpen: boolean;

  setIsAutoplayEnabled: (isAutoplayEnabled: boolean) => void;
  setWaveformColors: (waveformColors: WaveformColors) => void;
  setIsWaveformDetailed: (isWaveformDetailed: boolean) => void;
  setReviewDefaults: (reviewDefaults: SwipesFormOptions) => void;
  open: () => void;
  close: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      isAutoplayEnabled: true,
      waveformColors: "green",
      isWaveformDetailed: false,
      reviewDefaults: { backup_enabled: true, remove_from_likes: false },
      isOpen: false,

      setIsAutoplayEnabled: (isAutoplayEnabled) => set({ isAutoplayEnabled }),
      setWaveformColors: (waveformColors) => set({ waveformColors }),
      setIsWaveformDetailed: (isWaveformDetailed) => set({ isWaveformDetailed }),
      setReviewDefaults: (reviewDefaults) => set({ reviewDefaults }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
    }),
    {
      name: storageKeys.settings,
      partialize: ({ isAutoplayEnabled, waveformColors, isWaveformDetailed, reviewDefaults }) => ({
        isAutoplayEnabled,
        waveformColors,
        isWaveformDetailed,
        reviewDefaults,
      }),
    }
  )
);
