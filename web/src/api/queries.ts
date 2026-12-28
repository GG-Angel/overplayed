import {
  type DefaultOptions,
  skipToken,
  experimental_streamedQuery as streamedQuery,
  useQuery,
} from "@tanstack/react-query";
import type { TrackResponse } from "./generated/model";
import { getGetPlaylistQueryKey, streamPlaylistTracks } from "./generated/playlists";

export const QUERY_CONFIG = {
  queries: {
    refetchOnWindowFocus: false,
    retry: false,
  },
} satisfies DefaultOptions;

export const usePlaylistTracks = (playlistId: string | undefined) =>
  useQuery({
    queryKey: [...getGetPlaylistQueryKey(playlistId), "tracks"],
    queryFn: playlistId
      ? streamedQuery({
          streamFn: async ({ signal }) =>
            streamNdjson<TrackResponse>(await streamPlaylistTracks(playlistId, { signal })),
          reducer: (tracks, batch: TrackResponse[]) => tracks.concat(batch),
          initialValue: [] as TrackResponse[],
        })
      : skipToken,
    structuralSharing: false,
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
