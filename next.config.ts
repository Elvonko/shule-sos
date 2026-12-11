import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
  experimental: {
    serverActions: {
      bodySizeLimit: "1mb",
    },
  },
  // Keep the familiar marketing URLs working: /features.html, /pricing.html…
  async rewrites() {
    return [
      { source: "/index.html", destination: "/" },
      { source: "/features.html", destination: "/features" },
      { source: "/pricing.html", destination: "/pricing" },
      { source: "/blog.html", destination: "/blog" },
      { source: "/contact.html", destination: "/contact" },
    ];
  },
};

export default nextConfig;
