import { useQueries } from "@tanstack/react-query";
import type { TrackResponse } from "@/api/generated/model";
import { previewAudioQueryOptions } from "./usePreviewAudio";

const PRELOAD_COUNT = 4;

const usePreloadTrackAudio = (tracks: TrackResponse[], currentTrackIndex: number) => {
  const window = tracks.slice(currentTrackIndex, currentTrackIndex + PRELOAD_COUNT + 1);
  const isrcs = new Set(window.map((track) => track.external_ids.isrc));

  useQueries({
    queries: [...isrcs].map(previewAudioQueryOptions),
    combine: () => null,
  });
};

export default usePreloadTrackAudio;
