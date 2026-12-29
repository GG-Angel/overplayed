import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps, Suspense } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { useSettingsStore } from "@/features/settings/store/settingsStore";
import { storageKeys } from "@/lib/storage";
import PreviewPlayer from "./PreviewPlayer";

const wavesurfer = vi.hoisted(() => {
  const listeners: Record<string, () => void> = {};
  const state = { isPlaying: false, duration: 0, time: 0, volume: 1 };
  const setIsPlaying = (isPlaying: boolean) => {
    state.isPlaying = isPlaying;
    listeners[isPlaying ? "play" : "pause"]();
  };

  return {
    state,
    finishLoading: (duration: number) => {
      state.duration = duration;
      listeners.ready();
    },
    instance: {
      on: (event: string, listener: () => void) => {
        listeners[event] = listener;
      },
      loadBlob: () => Promise.resolve(),
      play: async () => setIsPlaying(true),
      pause: () => setIsPlaying(false),
      playPause: async () => setIsPlaying(!state.isPlaying),
      isPlaying: () => state.isPlaying,
      getDuration: () => state.duration,
      getCurrentTime: () => state.time,
      setTime: (time: number) => {
        state.time = time;
      },
      setVolume: (volume: number) => {
        state.volume = volume;
      },
      setOptions: () => undefined,
      destroy: () => undefined,
    },
  };
});

vi.mock("wavesurfer.js", () => ({ default: { create: () => wavesurfer.instance } }));

const SONG = new Blob(["song"]);

const renderPlayer = async (props: Partial<ComponentProps<typeof PreviewPlayer>> = {}) => {
  const player = (overrides: typeof props) => (
    <Suspense>
      <PreviewPlayer audio={SONG} isLoading={false} isError={false} {...props} {...overrides} />
    </Suspense>
  );
  const { rerender } = render(player({}));
  await screen.findByRole("button", { name: /play|pause/i });
  return (overrides: typeof props) => rerender(player(overrides));
};

const press = (key: string) => act(async () => fireEvent.keyDown(window, { key }));

beforeEach(() => {
  localStorage.clear();
  Object.assign(wavesurfer.state, { isPlaying: false, duration: 0, time: 0, volume: 1 });
  useSettingsStore.setState({ isAutoplayEnabled: false });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

test("starts the song by itself with autoplay on", async () => {
  useSettingsStore.setState({ isAutoplayEnabled: true });

  await renderPlayer();

  expect(await screen.findByRole("button", { name: "Pause" })).toBeEnabled();
  expect(wavesurfer.state.isPlaying).toBe(true);
});

test("space plays and pauses the song", async () => {
  await renderPlayer();

  await press(" ");
  expect(wavesurfer.state.isPlaying).toBe(true);

  await press(" ");
  expect(wavesurfer.state.isPlaying).toBe(false);
});

test("space does not play the previous song on a track without a preview", async () => {
  const update = await renderPlayer();
  await press(" ");
  update({ audio: null });
  expect(wavesurfer.state.isPlaying).toBe(false);

  await press(" ");

  expect(wavesurfer.state.isPlaying).toBe(false);
  expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
});

test("skipping does nothing until the song has loaded", async () => {
  await renderPlayer();

  await press("e");

  expect(wavesurfer.state.time).toBe(0);
});

test("skipping moves five seconds and wraps around the song", async () => {
  await renderPlayer();
  act(() => wavesurfer.finishLoading(30));

  await press("e");
  expect(wavesurfer.state.time).toBe(5);

  await press("q");
  await press("q");
  expect(wavesurfer.state.time).toBe(25);
});

test.each([
  ["no preview :(", { audio: null }],
  ["failed to load preview :(", { audio: undefined, isError: true }],
])("shows %s", async (message, props) => {
  await renderPlayer(props);

  expect(screen.getByText(message)).toBeInTheDocument();
});

test("shows no message while the preview loads", async () => {
  await renderPlayer({ audio: undefined, isLoading: true });

  expect(screen.queryByText(/preview/)).not.toBeInTheDocument();
});

test("uses the saved volume and restores it after a mute from the button or the keyboard", async () => {
  localStorage.setItem(storageKeys.volume, "0.8");
  await renderPlayer();
  expect(wavesurfer.state.volume).toBe(0.8);

  fireEvent.click(screen.getByRole("button", { name: "Mute" }));
  expect(wavesurfer.state.volume).toBe(0);

  await press("m");
  expect(wavesurfer.state.volume).toBe(0.8);
});
