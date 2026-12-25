import type { Metadata } from "next";
import type { ReactNode } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { AppProvider } from "./AppProvider";
import "@/index.css";

const SITE_URL = "https://overplayed.gaelangel.com/";
const DESCRIPTION =
  "Tinder for your Spotify playlists. Swipe right to keep, left to cut. Clean up years of saved songs in minutes.";

export const metadata: Metadata = {
  title: "Overplayed",
  description: DESCRIPTION,
  icons: { icon: { url: "/favicon.svg", type: "image/svg+xml" } },
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: "website",
    url: SITE_URL,
    title: "Overplayed — Swipe to Clean Up Your Spotify Playlists",
    description: DESCRIPTION,
  },
};

type RootLayoutProps = {
  children: ReactNode;
};

const RootLayout = ({ children }: RootLayoutProps) => {
  return (
    <html lang="en" style={{ backgroundColor: "oklch(0.1822 0 0)" }}>
      <body>
        <div id="root">
          <AppProvider>
            <AppLayout>{children}</AppLayout>
          </AppProvider>
        </div>
      </body>
    </html>
  );
};

export default RootLayout;
