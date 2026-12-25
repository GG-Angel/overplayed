import type { Metadata } from "next";

const SITE_URL = "https://overplayed.gaelangel.com/";

export const DESCRIPTION =
  "Tinder for your Spotify playlists. Swipe right to keep, left to cut. Clean up years of saved songs in minutes.";

export const OPEN_GRAPH: Metadata["openGraph"] = {
  type: "website",
  title: "Overplayed — Swipe to Clean Up Your Spotify Playlists",
  description: DESCRIPTION,
};

export const buildPublicPageMetadata = (path: string): Metadata => {
  const url = new URL(path, SITE_URL).href;

  return { alternates: { canonical: url }, openGraph: { ...OPEN_GRAPH, url } };
};
