import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/app-url";

/** Public pages are crawlable; private areas and booking confirmations are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/portal",
        "/admin",
        "/invite",
        "/api",
        "/sign-in",
        "/c/*/booked",
      ],
    },
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
