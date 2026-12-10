import type { MetadataRoute } from "next";
import { LORE_ARTICLES, SITE } from "@/lib/content";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url.replace(/\/$/, "");
  return [
    { url: `${base}/`, lastModified: new Date(), changeFrequency: "weekly", priority: 1.0 },
    { url: `${base}/library`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.95 },
    { url: `${base}/timeline`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/free-guide`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/membership`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/shop`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.8 },
    ...LORE_ARTICLES.map((a) => ({
      url: `${base}/lore/${a.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),
  ];
}
