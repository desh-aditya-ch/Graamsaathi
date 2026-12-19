import type { NextConfig } from "next";

// Flask backend (backend/app.py). Browser calls /api/* on this site; Next proxies them,
// so there is no CORS and the mic/camera work on http://localhost:3000.
const BACKEND = process.env.GRAMSAATHI_API ?? process.env.MUNSHI_API ?? "http://localhost:5000";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    proxyTimeout: 120_000,            // document OCR + Claude can take 20-40 s
    proxyClientMaxBodySize: "20mb",   // camera photos
  },
  // Keep trailing slashes: Flask routes like /api/dashboard/ redirect to an absolute
  // http://localhost:5000 URL when the slash is missing, which the browser blocks ("Failed to fetch").
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/api/:path*/", destination: `${BACKEND}/api/:path*/` },
      { source: "/api/:path*", destination: `${BACKEND}/api/:path*` },
    ];
  },
};

export default nextConfig;
