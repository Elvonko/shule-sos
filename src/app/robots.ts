import type { MetadataRoute } from "next";

const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/login",
          "/admin",
          "/dashboard",
          "/students",
          "/guardians",
          "/fees",
          "/attendance",
          "/timetable",
          "/messages",
          "/capitation",
          "/audit",
          "/security",
          "/portal",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
