import {
  type DefaultOptions,
  skipToken,
  experimental_streamedQuery as streamedQuery,
  useQueries,
  useQuery,
} from "@tanstack/react-query";
import type { TrackResponse } from "./generated/model";
import { getGetPlaylistQueryKey, streamPlaylistTracks } from "./generated/playlists";
import { getGetTrackPreviewQueryOptions } from "./generated/previews";

export const QUERY_CONFIG = {
  queries: {
    refetchOnWindowFocus: false,
    retry: false,
  },
} satisfies DefaultOptions;

const DEFAULT_PREVIEW_STALE_TIME_MS = 10 * 60 * 1000;

export const usePlaylistTracks = (playlistId: string | undefined) =>
  useQuery({
    queryKey: [...getGetPlaylistQueryKey(playlistId), "tracks"],
    queryFn: playlistId
      ? streamedQuery({
          streamFn: async ({ signal }) =>
            streamNdjson<TrackResponse>(await streamPlaylistTracks(playlistId, { signal })),
          reducer: (tracks, batch) => tracks.concat(batch),
          initialValue: [] as TrackResponse[],
        })
      : skipToken,
    structuralSharing: false,
  });

const trackPreviewQueryOptions = (isrc: string | null | undefined) =>
  getGetTrackPreviewQueryOptions(isrc, {
    query: {
      staleTime: ({ state }) => {
        if (!state.data?.expires_in) return DEFAULT_PREVIEW_STALE_TIME_MS;
        return state.data.expires_in * 1000; // expires_in is in secs, convert to ms
      },
    },
  });

export const useTrackPreview = (isrc: string | null | undefined) =>
  useQuery(trackPreviewQueryOptions(isrc));

export const useTrackPreviews = (isrcs: (string | null | undefined)[]) =>
  useQueries({
    queries: isrcs.map((isrc) => trackPreviewQueryOptions(isrc)),
    combine: (results) => ({
      urls: results
        .filter((p) => p.isSuccess)
        .map((p) => p.data.url)
        .filter((url) => url != null),
      isLoading: results.some((p) => p.isLoading),
    }),
  });

/**
 * Streams NDJSON items, yielding one batch per read.
 */
async function* streamNdjson<T>(response: Response) {
  if (!response.body) throw new Error("Stream response has no body");

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const parseLines = (lines: string[]) =>
    lines.filter((line) => line.trim()).map((line): T => JSON.parse(line));

  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const lines = (buffer + value).split("\n");
      buffer = lines.pop() ?? ""; // the last entry is an incomplete line

      const batch = parseLines(lines);
      if (batch.length) yield batch;
    }

    const trailing = parseLines([buffer]);
    if (trailing.length) yield trailing;
  } finally {
    await reader.cancel();
  }
}
