export const WAVEFORM_COLORS = {
  green: {
    label: "Green",
    description: "One color for the whole song.",
    colors: null,
  },
  rgb: {
    label: "RGB",
    description: "Red bass, green mids, blue highs.",
    colors: ["#ff2a2a", "#2bd94a", "#2f7dff"],
  },
  threeBand: {
    label: "3Band",
    description: "Blue bass, orange mids, white highs.",
    colors: ["#2053d9", "#f2aa3c", "#ffffff"],
  },
};

export type WaveformColors = keyof typeof WAVEFORM_COLORS;

export const isWaveformColors = (value: string): value is WaveformColors =>
  value in WAVEFORM_COLORS;
