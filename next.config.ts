import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Stops Next.js from writing an AGENTS.md file. CLAUDE.md holds our rules.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The terminal would show the secret in these addresses, and what forms send, such as
  // passwords, a family's private link and a QR code's link.
  logging: {
    incomingRequests: { ignore: [/^\/(i|u|setup|reset)\//] },
    serverFunctions: false,
  },
  // A family's link opens without an account. Search engines and other websites must
  // never get it, also when the link has stopped working.
  async headers() {
    const secret = [
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/i/:token*", headers: secret },
      // What an event's QR code opens.
      { source: "/u/:token*", headers: secret },
      // A couple's website is for the people who get its link, not for search engines.
      {
        source: "/w/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
