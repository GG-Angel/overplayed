import { create } from "zustand";
import { persist } from "zustand/middleware";
import { storageKeys } from "@/lib/storage";
import type { WaveformColors } from "../waveformColors";

type SettingsState = {
  waveformColors: WaveformColors;
  isWaveformDetailed: boolean;
  isOpen: boolean;

  setWaveformColors: (waveformColors: WaveformColors) => void;
  setIsWaveformDetailed: (isWaveformDetailed: boolean) => void;
  open: () => void;
  close: () => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      waveformColors: "green",
      isWaveformDetailed: false,
      isOpen: false,

      setWaveformColors: (waveformColors) => set({ waveformColors }),
      setIsWaveformDetailed: (isWaveformDetailed) => set({ isWaveformDetailed }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
    }),
    {
      name: storageKeys.settings,
      partialize: ({ waveformColors, isWaveformDetailed }) => ({
        waveformColors,
        isWaveformDetailed,
      }),
    }
  )
);
