import { isAxiosError } from "axios";
import z, { type ZodType } from "zod";
import { type AccessRequestForm, accessStatusSchema, queueStatusSchema } from "@/types/queue";
import {
  currentUserSchema,
  playlistSchema,
  trackPreviewSchema,
  trackSchema,
} from "@/types/spotify";
import { countersSchema, userStatsSchema } from "@/types/stats";
import {
  type SwipesForm,
  swipesLeaderboardSchema,
  swipesSubmissionResultSchema,
} from "@/types/swipes";
import { api } from "./api-client";

export const getCurrentUser = async () => {
  try {
    return currentUserSchema.parse(await api.get("/api/users/me"));
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) {
      return null;
    }
    throw error;
  }
};

export const getPlaylist = async (playlistId: string) => {
  return playlistSchema.parse(await api.get(`/api/playlists/${playlistId}`));
};

export const getPlaylists = async () => {
  return z.array(playlistSchema).parse(await api.get("/api/playlists"));
};

export const getPlaylistTracks = (playlistId: string, signal?: AbortSignal) => {
  return fetchStreamedJson(`/api/playlists/${playlistId}/tracks`, trackSchema, signal);
};

export const getTrackPreview = async (isrc: string) => {
  return trackPreviewSchema.parse(await api.get(`/api/previews/${isrc}`));
};

export const getCounters = async () => {
  return countersSchema.parse(await api.get(`/api/stats`));
};

export const getUserStats = async () => {
  return userStatsSchema.parse(await api.get(`/api/stats/me`));
};

export const getLeaderboard = async () => {
  return swipesLeaderboardSchema.parse(await api.get("/api/users/leaderboard"));
};

export const postPlaylistSwipes = async (playlistId: string, form: SwipesForm) => {
  return swipesSubmissionResultSchema.parse(
    await api.post(`/api/playlists/${playlistId}/swipes`, form)
  );
};

export const postLogout = async () => await api.post("/api/auth/logout");

export const getQueueStatus = async () => {
  return queueStatusSchema.parse(await api.get("/api/queue/overview"));
};

export const getAccessStatus = async (userEmail: string) => {
  try {
    return accessStatusSchema.parse(
      await api.get(`/api/queue/users/${encodeURIComponent(userEmail)}`)
    );
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) {
      return null;
    }
    throw error;
  }
};

export const postAccessRequest = async (form: AccessRequestForm, turnstileToken: string) => {
  await api.post("/api/queue/requests", {
    ...form,
    "cf-turnstile-response": turnstileToken,
  });
};

// --- Helpers ---

/**
 * Streams JSON Lines items, yielding one batch per read.
 * @param url The url to fetch from.
 * @param schema The Zod schema to validate each line of the response.
 * @param signal Optional AbortSignal to cancel the request.
 */
async function* fetchStreamedJson<T>(url: string, schema: ZodType<T>, signal?: AbortSignal) {
  const response = await fetch(url, {
    headers: { Accept: "application/jsonl" },
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`Failed to fetch stream: ${response.statusText}`);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const parseLines = (lines: string[]) =>
    lines.filter((line) => line.trim()).map((line) => schema.parse(JSON.parse(line)));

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
