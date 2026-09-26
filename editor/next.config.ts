import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  serverExternalPackages: ["fontkit"],
  devIndicators: false,
};

export default nextConfig;
