import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import type { TrackResponse } from "@/api/generated/model";
import { TRACK } from "@/test/fixtures";
import usePreloadTrackAudio from "./usePreloadTrackAudio";
import usePreviewAudio from "./usePreviewAudio";

const CDN = "https://cdn.example.com/";
const buildTrack = (isrc: string): TrackResponse => ({ ...TRACK, external_ids: { isrc } });
const TRACKS = Array.from({ length: 10 }, (_, i) => buildTrack(`track-${i}`));

const downloads: { isrc: string; signal: AbortSignal | null | undefined }[] = [];
let respondWithAudio: () => Promise<Response>;

const getDownloadedIsrcs = () => downloads.map(({ isrc }) => isrc);

const renderPlayer = (tracks: TrackResponse[] = TRACKS) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(
    ({ currentIndex }) => {
      usePreloadTrackAudio(tracks, currentIndex);
      return usePreviewAudio(tracks.at(currentIndex)?.external_ids.isrc);
    },
    { wrapper, initialProps: { currentIndex: 0 } }
  );
};

beforeEach(() => {
  downloads.length = 0;
  respondWithAudio = async () => new Response("audio");
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = String(input);
    const isrc = url.split("/").at(-1) ?? "";
    if (!url.startsWith(CDN)) {
      return Promise.resolve(
        Response.json({ isrc, url: isrc === "no-preview" ? null : `${CDN}${isrc}` })
      );
    }
    downloads.push({ isrc, signal: init?.signal });
    return respondWithAudio();
  });
});

test("downloads the current track and the next four", async () => {
  renderPlayer();

  await waitFor(() => expect(downloads).toHaveLength(5));

  expect(getDownloadedIsrcs()).toEqual(["track-0", "track-1", "track-2", "track-3", "track-4"]);
});

test("has the next track ready and only downloads the one entering the window", async () => {
  const { result, rerender } = renderPlayer();
  await waitFor(() => expect(result.current.data).toBeInstanceOf(Blob));
  await waitFor(() => expect(downloads).toHaveLength(5));

  rerender({ currentIndex: 1 });

  expect(result.current.data).toBeInstanceOf(Blob);
  await waitFor(() => expect(downloads).toHaveLength(6));
  expect(downloads.at(-1)?.isrc).toBe("track-5");
});

test("has the previous track ready after an undo", async () => {
  const { result, rerender } = renderPlayer();
  await waitFor(() => expect(result.current.data).toBeInstanceOf(Blob));

  rerender({ currentIndex: 1 });
  rerender({ currentIndex: 0 });

  expect(result.current.data).toBeInstanceOf(Blob);
  expect(getDownloadedIsrcs().filter((isrc) => isrc === "track-0")).toHaveLength(1);
});

test("cancels downloads that leave the window and keeps the rest", async () => {
  respondWithAudio = () => new Promise(() => undefined);
  const { rerender } = renderPlayer();
  await waitFor(() => expect(downloads).toHaveLength(5));

  rerender({ currentIndex: 2 });

  expect(downloads.map(({ signal }) => signal?.aborted)).toEqual([true, true, false, false, false]);
});

test("reports a track without a preview", async () => {
  const { result } = renderPlayer([buildTrack("no-preview")]);

  await waitFor(() => expect(result.current.isSuccess).toBe(true));

  expect(result.current.data).toBeNull();
  expect(downloads).toHaveLength(0);
});

test("fails when the audio cannot be downloaded", async () => {
  respondWithAudio = async () => new Response(null, { status: 403 });
  const { result } = renderPlayer();

  await waitFor(() => expect(result.current.isError).toBe(true));
});
