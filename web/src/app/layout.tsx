import type { Metadata } from "next";
import type { ReactNode } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { DESCRIPTION, OPEN_GRAPH } from "@/lib/metadata";
import { AppProvider } from "./AppProvider";
import "@/index.css";

export const metadata: Metadata = {
  title: { default: "Overplayed", template: "%s · Overplayed" },
  description: DESCRIPTION,
  icons: { icon: { url: "/favicon.svg", type: "image/svg+xml" } },
  openGraph: OPEN_GRAPH,
};

interface RootLayoutProps {
  children: ReactNode;
}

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
