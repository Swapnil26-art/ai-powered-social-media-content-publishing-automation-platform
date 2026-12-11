import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prisma and BullMQ are server-only packages that must not be bundled.
  serverExternalPackages: ["@prisma/client", "prisma", "bullmq", "ioredis"],
  poweredByHeader: false,
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
