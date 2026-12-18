import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js logo badge in the corner during development (errors still show).
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Keep pages you've visited in the browser for 5 minutes, so going back to the feed or a paper
    // shows at once instead of loading again. Anything you change (star, status, notes, interests)
    // still updates right away: those actions refresh the pages.
    staleTimes: { dynamic: 300 },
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
