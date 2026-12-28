export const WAVEFORM_PALETTES = {
  green: { label: "Green", colors: null },
  serato: { label: "Serato", colors: ["#ff2a2a", "#2bd94a", "#2f7dff"] },
  rekordbox: { label: "Rekordbox", colors: ["#2053d9", "#f2aa3c", "#ffffff"] },
  engineDj: { label: "Engine DJ", colors: ["#2971f6", "#62ea52", "#ffffff"] },
  traktor: { label: "Traktor", colors: ["#3769c8", "#b9aaff", "#ebfffa"] },
};

export type WaveformPalette = keyof typeof WAVEFORM_PALETTES;
