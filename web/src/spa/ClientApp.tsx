"use client";

import dynamic from "next/dynamic";
import { StrictMode } from "react";

const App = dynamic(() => import("./App"), { ssr: false });

const ClientApp = () => (
  <StrictMode>
    <App />
  </StrictMode>
);

export default ClientApp;
