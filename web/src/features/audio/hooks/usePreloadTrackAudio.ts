import type { TrackResponse } from "@/api/generated/model";
import { useTrackPreviews } from "@/api/queries";
import usePreloadAudio from "@/features/audio/hooks/usePreloadAudio";

const PRELOAD_RANGE = 5;

const usePreloadTrackAudio = (tracks: TrackResponse[], currentTrackIndex: number) => {
  const start = Math.max(0, currentTrackIndex - PRELOAD_RANGE);
  const end = Math.min(tracks.length, currentTrackIndex + PRELOAD_RANGE);

  const window = tracks.slice(start, end).map((track) => track.external_ids.isrc);

  const trackPreviews = useTrackPreviews(window);
  return usePreloadAudio(trackPreviews.urls);
};

export default usePreloadTrackAudio;
