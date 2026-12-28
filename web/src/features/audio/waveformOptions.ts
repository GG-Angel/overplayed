import type { WaveSurferOptions } from "wavesurfer.js";

export const WAVEFORM_OPTIONS = {
  waveColor: "gray",
  height: "auto",
  normalize: true,
} satisfies Partial<WaveSurferOptions>;
