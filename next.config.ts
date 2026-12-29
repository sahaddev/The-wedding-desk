import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Stops Next.js from writing an AGENTS.md file. CLAUDE.md holds our rules.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
