import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  allowedDevOrigins: [
    "smartguard.xzynetic.engineer",
    "192.168.254.135",
    "192.168.1.22",
    "localhost",
    "127.0.0.1",
  ],
  compress: process.env.NODE_ENV === "production",
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "motion"],
    staleTimes: {
      dynamic: 180,
      static: 300,
    },
    turbopackFileSystemCacheForDev: false,
  },
  async headers() {
    return [
      {
        // Service worker itself must not be cached by HTTP cache
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        // Web app manifest caching
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
