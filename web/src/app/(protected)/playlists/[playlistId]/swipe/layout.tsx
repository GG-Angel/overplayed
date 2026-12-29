import type { Metadata } from "next";
import type { ReactNode } from "react";
import SwipeProvider from "@/features/swipe/provider/SwipeProvider";

export const metadata: Metadata = { title: "Swipe" };

interface SwipeLayoutProps {
  children: ReactNode;
}

const SwipeLayout = ({ children }: SwipeLayoutProps) => <SwipeProvider>{children}</SwipeProvider>;

export default SwipeLayout;
