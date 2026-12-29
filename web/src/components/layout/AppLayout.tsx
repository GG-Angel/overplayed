import type { ReactNode } from "react";
import Navbar from "./Navbar";

type AppLayoutProps = {
  children: ReactNode;
};

const AppLayout = ({ children }: AppLayoutProps) => {
  return (
    <div className="isolate flex flex-col h-svh pt-navbar">
      <Navbar />
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );
};

export default AppLayout;
