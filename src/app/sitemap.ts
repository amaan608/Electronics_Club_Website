import type { MetadataRoute } from "next";
import { database } from "@/lib/db";
import { ClubEvent, Project } from "@/lib/community-models";

// Rebuilt on each request, so new events and projects show up without a redeploy.
export const dynamic = "force-dynamic";

function siteUrl() {
  return new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000").origin;
}

// The public pages Google should know about. Account, admin and sign-in pages are left out.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const pages: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/events`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/projects`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/team`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/announcements`, changeFrequency: "weekly", priority: 0.7 },
  ];
  if (!process.env.MONGODB_URI) return pages;
  try {
    await database();
    const [events, projects] = await Promise.all([
      ClubEvent.find({ published: true }).select("slug updatedAt").lean(),
      Project.find({ published: true }).select("slug updatedAt").lean(),
    ]);
    for (const e of events)
      pages.push({ url: `${base}/events/${e.slug}`, lastModified: e.updatedAt, changeFrequency: "weekly", priority: 0.8 });
    for (const p of projects)
      pages.push({ url: `${base}/projects/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "monthly", priority: 0.6 });
  } catch {
    // If the database is unreachable, still serve the fixed pages.
  }
  return pages;
}
