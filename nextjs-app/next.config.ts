import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second build (e.g. a local production test) run beside `next dev` without sharing .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The research page used to be Mobbin-only.
  async redirects() {
    return [{ source: "/mobbin", destination: "/research", permanent: true }];
  },
  env: {
    // Matches the behavior of `sanity dev` which sets styled-components to use the fastest way of inserting CSS rules in both dev and production. It's default behavior is to disable it in dev mode.
    SC_DISABLE_SPEEDY: "false",
  },
};

export default nextConfig;
