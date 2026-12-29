import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import type { PlaylistResponse, TrackResponse } from "@/api/generated/model";
import { saveToStorage, storageKeys } from "@/lib/storage";
import { createQueryWrapper, stubApi } from "@/test/api";
import { PLAYLIST, TRACK } from "@/test/fixtures";
import SwipeProvider from "../provider/SwipeProvider";
import type { Swipe } from "../store/swipeStore";

export const TRACKS = ["A", "B", "C"].map((name) => ({ ...TRACK, id: name, uri: name, name }));

export const encodeTracks = (tracks: TrackResponse[]) =>
  tracks.map((track) => `${JSON.stringify(track)}\n`).join("");

const THREE_TRACK_PLAYLIST = { ...PLAYLIST, tracks: { total: TRACKS.length } };

interface SwipeSession {
  playlist?: PlaylistResponse;
  savedSwipes?: Swipe[];
  routes?: Parameters<typeof stubApi>[0];
}

export const renderSwipeSession = (
  children: ReactNode,
  { playlist = THREE_TRACK_PLAYLIST, savedSwipes = [], routes }: SwipeSession = {}
) => {
  saveToStorage(sessionStorage, storageKeys.swipes(playlist.id, playlist.snapshot_id), savedSwipes);
  const api = stubApi({
    "/api/playlists/playlist": () => Response.json(playlist),
    "/api/playlists/playlist/tracks": () => new Response(encodeTracks(TRACKS)),
    ...routes,
  });
  const view = render(<SwipeProvider>{children}</SwipeProvider>, {
    wrapper: createQueryWrapper(),
  });

  return { api, ...view };
};
