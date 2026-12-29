import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { getGetTrackPreviewQueryKey, getTrackPreview } from "@/api/generated/previews";

const downloadPreviewAudio = async (isrc: string, signal: AbortSignal) => {
  const { url } = await getTrackPreview(isrc, { signal });
  if (!url) {
    return null;
  }

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Failed to download preview: ${response.status}`);
  }
  return response.blob();
};

export const previewAudioQueryOptions = (isrc: string | null | undefined) =>
  queryOptions({
    queryKey: [...getGetTrackPreviewQueryKey(isrc), "audio"],
    queryFn: isrc ? ({ signal }) => downloadPreviewAudio(isrc, signal) : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
  });

const usePreviewAudio = (isrc: string | null | undefined) =>
  useQuery(previewAudioQueryOptions(isrc));

export default usePreviewAudio;
