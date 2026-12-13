import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LORE_ARTICLES, MERCH_ITEMS, SITE } from "@/lib/content";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export function generateStaticParams() {
  return LORE_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = LORE_ARTICLES.find((a) => a.slug === slug);
  if (!article) return {};
  const img = article.image || "/images/hero_banner.jpg";
  return {
    title: article.seoTitle,
    description: article.description,
    alternates: { canonical: `${SITE.url}/lore/${article.slug}` },
    openGraph: {
      title: article.seoTitle,
      description: article.description,
      images: [img],
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: article.seoTitle,
      description: article.description,
      images: [img],
    },
  };
}

export default async function LoreArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const artIdx = LORE_ARTICLES.findIndex((a) => a.slug === slug);
  const article = artIdx >= 0 ? LORE_ARTICLES[artIdx] : undefined;
  if (!article) notFound();

  const prevArticle = artIdx > 0 ? LORE_ARTICLES[artIdx - 1] : null;
  const nextArticle = artIdx < LORE_ARTICLES.length - 1 ? LORE_ARTICLES[artIdx + 1] : null;
  const featuredMerch = MERCH_ITEMS[artIdx % MERCH_ITEMS.length];

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    image: `${SITE.url}${article.image}`,
    author: { "@type": "Organization", name: SITE.name },
    publisher: { "@type": "Organization", name: SITE.name },
    mainEntityOfPage: `${SITE.url}/lore/${article.slug}`,
  };

  const videoLd = article.youtubeId
    ? {
        "@context": "https://schema.org",
        "@type": "VideoObject",
        name: article.title,
        description: article.description,
        thumbnailUrl: `https://i.ytimg.com/vi/${article.youtubeId}/hqdefault.jpg`,
        contentUrl: `https://youtu.be/${article.youtubeId}`,
        embedUrl: `https://www.youtube.com/embed/${article.youtubeId}`,
        uploadDate: "2026-11-01T00:00:00Z",
      }
    : null;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE.url },
      { "@type": "ListItem", position: 2, name: "Lore Archives", item: `${SITE.url}/lore` },
      { "@type": "ListItem", position: 3, name: article.title, item: `${SITE.url}/lore/${article.slug}` },
    ],
  };

  const faqLd =
    article.faqs && article.faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: article.faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }
      : null;

  return (
    <article className="mx-auto max-w-4xl px-5 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {videoLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(videoLd) }} />}
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-[#8A8070]">
        <Link href="/" className="hover:text-[#E7CA88]">Home</Link>
        <span>/</span>
        <Link href="/lore" className="hover:text-[#E7CA88]">Lore Wiki</Link>
        <span>/</span>
        <span className="text-[#C8A15A]">{article.category}</span>
      </nav>

      <div className="mt-4 text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
        {article.category} · {article.readTime}
      </div>
      <h1 className="font-serif-display mt-2 text-3xl font-bold leading-tight md:text-5xl">{article.title}</h1>
      <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">{article.description}</p>

      <div className="mt-5">
        <ViralShareBar
          title={article.title}
          text={`Deep Tolkien lore guide: ${article.title}`}
          path={`/lore/${article.slug}`}
        />
      </div>

      {/* Embedded Illustrated Episode (lazy-loaded for fast mobile LCP) */}
      <div className="mt-8 overflow-hidden rounded-2xl border border-[#2C261D] bg-black shadow-2xl">
        <div className="aspect-video">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${article.youtubeId}`}
            title={article.title}
            loading="lazy"
            allowFullScreen
          />
        </div>
      </div>

      {/* Quick Jump Pills */}
      <div className="mt-6 flex flex-wrap gap-2">
        {article.sections.map((s, i) => (
          <a
            key={s.heading}
            href={`#sec-${i}`}
            className="rounded-lg border border-[#2C261D] bg-[#110F0C] px-3 py-1.5 text-xs text-[#D8CEBC] hover:border-[#C8A15A] hover:text-[#E7CA88]"
          >
            {i + 1}. {s.heading}
          </a>
        ))}
      </div>

      {/* Article Body */}
      <div className="mt-10 space-y-10">
        {article.sections.map((s, i) => (
          <section key={s.heading} id={`sec-${i}`} className="scroll-mt-24">
            <h2 className="font-serif-display text-2xl font-semibold text-[#E7CA88]">{s.heading}</h2>
            <p className={`font-book mt-3 text-xl leading-relaxed text-[#D8CEBC] ${i === 0 ? "drop-cap" : ""}`}>
              {s.body}
            </p>
          </section>
        ))}
      </div>

      {/* FAQ Rich Snippet Section */}
      {article.faqs && article.faqs.length > 0 && (
        <section className="mt-12 rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">Frequently Asked Tolkien Questions</div>
          <div className="mt-4 space-y-4">
            {article.faqs.map((f) => (
              <div key={f.q} className="border-b border-[#241F18] pb-4 last:border-b-0 last:pb-0">
                <h3 className="font-serif-display text-base font-bold text-[#F1E9DA]">{f.q}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#B6AC9A]">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Contextual Collector's Merch Recommendation (S19) */}
      {featuredMerch && (
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C8A15A]/45 bg-[#120F0B] p-5">
          <div className="flex items-center gap-4">
            <img
              src={featuredMerch.image}
              alt={featuredMerch.title}
              loading="lazy"
              decoding="async"
              className="h-16 w-16 rounded-xl object-cover border border-[#2C261D]"
            />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#E7CA88]">
                COLLECTOR&apos;S TREASURY · 15% OFF WITH ARDA15
              </div>
              <div className="font-serif-display text-base font-bold text-[#F4ECDD]">{featuredMerch.title}</div>
              <div className="text-xs text-[#B8AE9C]">
                {featuredMerch.price} · {featuredMerch.giveawayBonus || "+25 Giveaway Tickets"}
              </div>
            </div>
          </div>
          <a
            href={`${SITE.shopifyStore}/discount/ARDA15?utm_source=chronicles_web&utm_medium=lore_contextual&utm_campaign=arda15_launch&utm_content=${encodeURIComponent(article.slug)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-[#C8A15A] px-4 py-2.5 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
          >
            Claim 15% OFF →
          </a>
        </div>
      )}

      {/* Prev / Next Chronicle Navigation (W18) */}
      {(prevArticle || nextArticle) && (
        <nav aria-label="Adjacent chronicles" className="mt-8 grid gap-4 sm:grid-cols-2">
          {prevArticle ? (
            <Link href={`/lore/${prevArticle.slug}`} className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 transition hover:border-[#C8A15A]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#9A9080]">← Previous Chronicle</div>
              <div className="font-serif-display mt-1 text-sm font-bold text-[#F1E9DA]">{prevArticle.title}</div>
            </Link>
          ) : <div />}
          {nextArticle && (
            <Link href={`/lore/${nextArticle.slug}`} className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 text-right transition hover:border-[#C8A15A]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#C8A15A]">Next Chronicle →</div>
              <div className="font-serif-display mt-1 text-sm font-bold text-[#F1E9DA]">{nextArticle.title}</div>
            </Link>
          )}
        </nav>
      )}

      {/* Inline Art Book Lead Magnet + Subscribe + Merch */}
      <div className="mt-12">
        <LeadMagnetStrip source={`lore-${article.slug}`} />
      </div>

      {/* Interactive Cross-Links */}
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        <Link href="/universe" className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 transition hover:border-[#C8A15A]">
          <div className="text-[11px] font-bold uppercase text-[#C8A15A]">Interactive Atlas</div>
          <div className="font-serif-display mt-1 text-base font-bold">Explore Arda Map &amp; Bloodlines →</div>
        </Link>
        <Link href="/canon" className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 transition hover:border-[#C8A15A]">
          <div className="text-[11px] font-bold uppercase text-[#C8A15A]">All 26 Books &amp; Letters</div>
          <div className="font-serif-display mt-1 text-base font-bold">Complete Tolkien Reading Order →</div>
        </Link>
        <Link href="/games" className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 transition hover:border-[#C8A15A]">
          <div className="text-[11px] font-bold uppercase text-[#C8A15A]">Mini-Games Arcade</div>
          <div className="font-serif-display mt-1 text-base font-bold">Play Daily Arda-dle &amp; House Quiz →</div>
        </Link>
      </div>

      {/* More Lore Guides */}
      <div className="mt-12 border-t border-[#2C261D] pt-8">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          More Encyclopedia Guides ({LORE_ARTICLES.length} Canonical Deep Dives)
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {LORE_ARTICLES.filter((x) => x.slug !== article.slug)
            .slice(0, 6)
            .map((x) => (
              <Link
                key={x.slug}
                href={`/lore/${x.slug}`}
                className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 transition hover:border-[#C8A15A]"
              >
                <div className="text-[11px] font-bold text-[#C8A15A]">
                  {x.category} · {x.readTime}
                </div>
                <div className="font-serif-display mt-1 text-base font-bold text-[#F1E9DA]">{x.title}</div>
              </Link>
            ))}
        </div>
      </div>
    </article>
  );
}
