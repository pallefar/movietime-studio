import type { MetadataRoute } from "next";
import { LORE_ARTICLES, SITE } from "@/lib/content";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url.replace(/\/$/, "");
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${base}/tv`, lastModified: now, changeFrequency: "weekly", priority: 0.96 },
    { url: `${base}/universe`, lastModified: now, changeFrequency: "weekly", priority: 0.98 },
    { url: `${base}/languages`, lastModified: now, changeFrequency: "weekly", priority: 0.98 },
    { url: `${base}/canon`, lastModified: now, changeFrequency: "weekly", priority: 0.96 },
    { url: `${base}/letters`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${base}/games`, lastModified: now, changeFrequency: "daily", priority: 0.95 },
    { url: `${base}/giveaway`, lastModified: now, changeFrequency: "weekly", priority: 0.96 },
    { url: `${base}/summit`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${base}/lore`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${base}/library`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/timeline`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/free-guide`, lastModified: now, changeFrequency: "monthly", priority: 0.92 },
    { url: `${base}/membership`, lastModified: now, changeFrequency: "monthly", priority: 0.88 },
    { url: `${base}/shop`, lastModified: now, changeFrequency: "weekly", priority: 0.92 },
    { url: `${base}/links`, lastModified: now, changeFrequency: "weekly", priority: 0.88 },
    ...LORE_ARTICLES.map((a) => ({
      url: `${base}/lore/${a.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.86,
    })),
  ];
}
