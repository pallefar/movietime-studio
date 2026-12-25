import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  webpack(config) {
    // The path tracer uses three's GPUTimer only if this version of three has it. Webpack calls
    // the missing name an error before that check can run, so the check is off for this package.
    config.module.rules.push({
      test: /node_modules[\\/]three-gpu-pathtracer[\\/].*\.js$/,
      parser: { exportsPresence: false },
    });
    return config;
  },
};

export default nextConfig;
