import type { MetadataRoute } from "next";

// Built per request so the sitemap address always uses the configured site URL.
export const dynamic = "force-dynamic";

// Lets search engines crawl the public site and points them to the sitemap.
// Private areas are listed so crawlers don't waste time on pages that need a sign-in.
export default function robots(): MetadataRoute.Robots {
  const base = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000").origin;
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/account", "/complete-profile", "/queries", "/events/*/register"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
