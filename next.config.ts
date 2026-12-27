import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: [
    "ffmpeg-static",
    "ffprobe-static",
    "pdf-parse",
    "@modelcontextprotocol/sdk",
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
  },
};

export default nextConfig;
