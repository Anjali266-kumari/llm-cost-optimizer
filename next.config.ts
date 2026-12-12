import type { NextConfig } from "next";

// Avoids child-process loopback TCP sockets for PostCSS/loaders, which fail with EACCES in restricted Windows environments.
const nextConfig: NextConfig = {
  experimental: {
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
};

export default nextConfig;
