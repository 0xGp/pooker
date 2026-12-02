import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@skill-arena/engine"],
  reactStrictMode: true,
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
