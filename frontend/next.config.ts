import type { NextConfig } from "next";
import { join } from "node:path";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "ik.imagekit.io", pathname: "/**" },
    ],
  },
  cacheComponents: true,
  partialPrefetching: true,
  webpack(config) {
    // The project also uses .mts modules for its Node test runners.
    config.module.rules.push({
      test: /\.mts$/,
      exclude: /node_modules/,
      use: join(process.cwd(), "tools", "typescript-mts-loader.cjs"),
    });
    return config;
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
