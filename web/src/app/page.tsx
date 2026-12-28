import type { Metadata } from "next";
import { buildPublicPageMetadata } from "@/lib/metadata";
import LandingPage from "@/views/LandingPage";

export const metadata: Metadata = {
  title: "Clean Up Your Spotify Playlists · Overplayed",
  ...buildPublicPageMetadata("/"),
};

const Page = () => <LandingPage />;

export default Page;
