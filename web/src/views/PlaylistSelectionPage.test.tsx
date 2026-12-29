import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { PlaylistResponse } from "@/api/generated/model";
import { createQueryWrapper, stubApi } from "@/test/api";
import { PLAYLIST } from "@/test/fixtures";
import PlaylistSelectionPage from "./PlaylistSelectionPage";

const push = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const buildPlaylist = (name: string, total: number): PlaylistResponse => ({
  ...PLAYLIST,
  id: name.toLowerCase(),
  name,
  tracks: { total },
});

const PLAYLISTS = [
  buildPlaylist("Gym", 20),
  buildPlaylist("Road Trip", 300),
  buildPlaylist("Empty", 0),
];

const renderPage = async (playlists = PLAYLISTS) => {
  stubApi({ "/api/playlists": () => Response.json(playlists) });
  render(<PlaylistSelectionPage />, { wrapper: createQueryWrapper() });
  await screen.findByText(playlists[0].name);
};

const getShownNames = () => screen.getAllByRole("img").map((cover) => cover.getAttribute("alt"));

test("says when the playlists could not be loaded", async () => {
  stubApi({ "/api/playlists": () => new Response(null, { status: 500 }) });
  render(<PlaylistSelectionPage />, { wrapper: createQueryWrapper() });

  expect(await screen.findByText("Failed to Load Playlists")).toBeVisible();
});

test("search ignores case and surrounding spaces", async () => {
  await renderPage();

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "  road TRIP " } });

  expect(getShownNames()).toEqual(["Road Trip"]);
});

test("the longest playlists come first until the sort is flipped", async () => {
  await renderPage();
  expect(getShownNames()).toEqual(["Road Trip", "Gym", "Empty"]);

  fireEvent.click(screen.getByRole("button", { name: "Track count" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Track count" })[1]);

  expect(getShownNames()).toEqual(["Empty", "Gym", "Road Trip"]);
});

test("choosing a playlist opens its swipe page", async () => {
  await renderPage();

  fireEvent.click(screen.getByRole("button", { name: /Gym/ }));

  expect(push).toHaveBeenCalledWith("/playlists/gym/swipe");
});

test("an empty playlist can't be chosen", async () => {
  await renderPage();

  expect(screen.getByRole("button", { name: /Empty/ })).toBeDisabled();
});

test("each sort starts in its own order", async () => {
  await renderPage();

  fireEvent.click(screen.getByRole("button", { name: "Track count" }));
  fireEvent.click(screen.getByRole("button", { name: "Alphabetical" }));
  expect(getShownNames()).toEqual(["Empty", "Gym", "Road Trip"]);

  fireEvent.click(screen.getByRole("button", { name: "Track count" }));
  expect(getShownNames()).toEqual(["Road Trip", "Gym", "Empty"]);
});

test("numbers in names sort by value", async () => {
  await renderPage([buildPlaylist("10 Hits", 1), buildPlaylist("2 Hits", 1)]);

  fireEvent.click(screen.getByRole("button", { name: "Track count" }));
  fireEvent.click(screen.getByRole("button", { name: "Alphabetical" }));

  expect(getShownNames()).toEqual(["2 Hits", "10 Hits"]);
});
