import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Run ESLint 10 via its CLI before Next 15 builds.
  eslint: { ignoreDuringBuilds: true },
  serverExternalPackages: ["@prisma/adapter-pg"],
};

export default nextConfig;
