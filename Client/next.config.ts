import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      {
        source: "/moderator",
        destination: "/admin/moderation",
        permanent: false,
      },
      {
        source: "/moderator/dashboard",
        destination: "/admin/moderation",
        permanent: false,
      },
      {
        source: "/moderator/listings",
        destination: "/admin/moderation/listings",
        permanent: false,
      },
      {
        source: "/moderator/listings/:listingId",
        destination: "/admin/moderation/listings/:listingId",
        permanent: false,
      },
      {
        source: "/moderator/listings/:listingId/history",
        destination: "/admin/moderation/listings/:listingId/history",
        permanent: false,
      },
      {
        source: "/moderator/history",
        destination: "/admin/moderation/history",
        permanent: false,
      },
      {
        source: "/moderator/profile",
        destination: "/admin/moderation/profile",
        permanent: false,
      },
      {
        source: "/moderator/reports",
        destination: "/admin/moderation/listings",
        permanent: false,
      },
    ];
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
