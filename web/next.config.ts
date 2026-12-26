import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  agentRules: false,
  typescript: {
    tsconfigPath: "tsconfig.app.json",
  },
  experimental: {
    useTypeScriptCli: true,
    agentUpgrade: false,
  },
};

export default nextConfig;
