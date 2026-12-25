import type { ReactNode } from "react";
import SwipeProvider from "@/features/swipe/provider/SwipeProvider";

type SwipeLayoutProps = {
  children: ReactNode;
};

const SwipeLayout = ({ children }: SwipeLayoutProps) => <SwipeProvider>{children}</SwipeProvider>;

export default SwipeLayout;
