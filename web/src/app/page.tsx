import type { Metadata } from "next";
import { buildPublicPageMetadata } from "@/lib/metadata";
import LandingPage from "@/views/LandingPage";

export const metadata: Metadata = {
  title: "Overplayed · Clean up your Spotify playlists",
  ...buildPublicPageMetadata("/"),
};

const Page = () => <LandingPage />;

export default Page;
