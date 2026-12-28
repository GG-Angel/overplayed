import { create } from "zustand";
import { persist } from "zustand/middleware";
import { storageKeys } from "@/lib/storage";
import type { WaveformPalette } from "../waveformPalettes";

type SettingsState = {
  waveformPalette: WaveformPalette;
  isWaveformDetailed: boolean;
  isOpen: boolean;

  setWaveformPalette: (waveformPalette: WaveformPalette) => void;
  setIsWaveformDetailed: (isWaveformDetailed: boolean) => void;
  open: () => void;
  close: () => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      waveformPalette: "green",
      isWaveformDetailed: false,
      isOpen: false,

      setWaveformPalette: (waveformPalette) => set({ waveformPalette }),
      setIsWaveformDetailed: (isWaveformDetailed) => set({ isWaveformDetailed }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
    }),
    {
      name: storageKeys.settings,
      partialize: ({ waveformPalette, isWaveformDetailed }) => ({
        waveformPalette,
        isWaveformDetailed,
      }),
    }
  )
);
