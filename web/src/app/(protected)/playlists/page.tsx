import type { Metadata } from "next";
import PlaylistSelectionPage from "@/views/PlaylistSelectionPage";

export const metadata: Metadata = { title: "Playlists" };

const Page = () => <PlaylistSelectionPage />;

export default Page;
