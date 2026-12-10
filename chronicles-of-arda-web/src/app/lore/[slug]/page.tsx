import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LORE_ARTICLES, SITE } from "@/lib/content";

export function generateStaticParams() {
  return LORE_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = LORE_ARTICLES.find((a) => a.slug === slug);
  if (!article) return {};
  return {
    title: article.seoTitle,
    description: article.description,
    openGraph: {
      title: article.seoTitle,
      description: article.description,
      images: [article.image],
      type: "article",
    },
  };
}

export default async function LoreArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = LORE_ARTICLES.find((a) => a.slug === slug);
  if (!article) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    image: `${SITE.url}${article.image}`,
    author: { "@type": "Organization", name: SITE.name },
    publisher: { "@type": "Organization", name: SITE.name },
  };

  return (
    <article className="mx-auto max-w-4xl px-5 py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="text-xs font-bold uppercase tracking-widest text-[#C8A253]">
        {article.category} · {article.readTime}
      </div>
      <h1 className="font-serif-display mt-3 text-3xl font-bold leading-tight md:text-5xl">{article.title}</h1>
      <p className="mt-4 text-base text-[#CFCAC0]">{article.description}</p>

      <div className="mt-8 overflow-hidden rounded-2xl border border-[#252836] bg-black">
        <div className="aspect-video">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${article.youtubeId}`}
            title={article.title}
            allowFullScreen
          />
        </div>
      </div>

      <div className="mt-10 space-y-8">
        {article.sections.map((s) => (
          <section key={s.heading}>
            <h2 className="font-serif-display text-2xl font-bold text-[#E8C97A]">{s.heading}</h2>
            <p className="mt-3 text-base leading-relaxed text-[#D8D3C8]">{s.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-12 rounded-2xl border border-[#C8A253]/40 bg-[#14161F] p-6">
        <div className="text-xs font-bold tracking-widest text-[#E8C97A]">FREE DOWNLOAD</div>
        <h3 className="font-serif-display mt-1 text-xl font-bold">
          Download the Illustrated First Age Compendium PDF + 10 HD Wallpapers
        </h3>
        <p className="mt-2 text-sm text-[#A6A298]">
          Get our illustrated character dossiers, chronological watch order, and 4K desktop art delivered instantly.
        </p>
        <Link
          href="/free-guide"
          className="mt-4 inline-block rounded-xl bg-[#C8A253] px-5 py-2.5 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
        >
          Get the Free Compendium →
        </Link>
      </div>

      <div className="mt-12 border-t border-[#252836] pt-8">
        <div className="text-xs font-bold tracking-widest text-[#C8A253]">MORE FIRST AGE GUIDES</div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {LORE_ARTICLES.filter((x) => x.slug !== article.slug).slice(0, 4).map((x) => (
            <Link
              key={x.slug}
              href={`/lore/${x.slug}`}
              className="rounded-xl border border-[#252836] bg-[#12141B] p-4 hover:border-[#C8A253]"
            >
              <div className="text-[11px] font-bold text-[#C8A253]">{x.category}</div>
              <div className="font-serif-display mt-1 text-base font-bold">{x.title}</div>
            </Link>
          ))}
        </div>
      </div>
    </article>
  );
}
