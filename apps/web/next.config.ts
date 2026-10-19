import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@skill-arena/engine"],
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
