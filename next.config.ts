import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep Next.js from writing its own AGENTS.md. Our rules are in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // An address that cannot be a court answers 404. The court page itself starts sending its grey boxes before it
  // knows whether the court exists, so its answer is always 200, with a "noindex" mark when the court is missing.
  rewrites: async () => ({
    beforeFiles: [],
    // After files, because the drawings are in public/courts
    afterFiles: [{ source: "/courts/:id((?![1-9]\\d{0,14}$)[^/]+)", destination: "/no-such-page" }],
    fallback: [],
  }),
};

export default nextConfig;
