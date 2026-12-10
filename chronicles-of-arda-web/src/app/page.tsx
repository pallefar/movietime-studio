import Link from "next/link";
import { EPISODES, LORE_ARTICLES, MEMBERSHIP_TIERS, MERCH_ITEMS, SITE } from "@/lib/content";

export default function HomePage() {
  return (
    <div>
      {/* Cinema Hero */}
      <section className="relative overflow-hidden border-b border-[#252836]">
        <div className="absolute inset-0">
          <img src="/images/hero_banner.jpg" alt="Chronicles of Arda" className="h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C10] via-[#0B0C10]/70 to-[#0B0C10]/40" />
        </div>
        <div className="relative mx-auto max-w-6xl px-5 py-20 md:py-28">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A253]/40 bg-[#C8A253]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#E8C97A]">
            THE SILMARILLION ILLUSTRATED · 15 LANGUAGES · BRITISH NARRATION
          </div>
          <h1 className="font-serif-display mt-5 max-w-3xl text-4xl font-bold leading-tight text-[#F4EFE6] md:text-6xl">
            Before Sauron, There Was the Music of Creation.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#CFCAC0] md:text-lg">
            Experience Tolkien&apos;s First Age as a full illustrated cinema series. Watch all episodes in 15 languages, explore our deep-lore wiki, download the free Illustrated First Age Compendium, and join the Inner Circle.
          </p>
          <div className="mt-8 flex flex-wrap gap-3.5">
            <a
              href={SITE.youtubeSubscribe}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl bg-[#C8A253] px-6 py-3.5 text-sm font-bold text-[#0B0C10] shadow-lg hover:bg-[#E8C97A]"
            >
              Watch on YouTube (@ChroniclesOfArdaTV)
            </a>
            <Link
              href="/free-guide"
              className="rounded-xl border border-[#C8A253]/60 bg-[#12141B]/90 px-6 py-3.5 text-sm font-semibold text-[#E8C97A] hover:bg-[#1A1D28]"
            >
              Download Free Compendium PDF + 4K Wallpapers
            </Link>
            <Link
              href="/membership"
              className="rounded-xl border border-[#2C3042] bg-[#12141B]/80 px-6 py-3.5 text-sm font-semibold text-[#F4EFE6] hover:border-[#C8A253]"
            >
              Join Inner Circle ($4/mo)
            </Link>
          </div>
        </div>
      </section>

      {/* Featured Episodes */}
      <section id="episodes" className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold tracking-widest text-[#C8A253]">FULL ILLUSTRATED FILMS</div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold">Watch the Series</h2>
          </div>
          <a href={SITE.playlistUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#E8C97A] hover:underline">
            Full YouTube Playlist (Parts I–IX) →
          </a>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {EPISODES.map((ep) => (
            <div key={ep.id} className="overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B]">
              <div className="relative aspect-video bg-black">
                <iframe
                  className="h-full w-full"
                  src={`https://www.youtube.com/embed/${ep.youtubeId}`}
                  title={ep.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between text-xs text-[#C8A253]">
                  <span className="font-bold tracking-wider">{ep.part}</span>
                  <span>{ep.duration} · {ep.languages} Languages</span>
                </div>
                <h3 className="font-serif-display mt-1.5 text-xl font-bold">{ep.title}</h3>
                <p className="mt-1 text-xs text-[#A6A298]">{ep.subtitle}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#CFCAC0]">{ep.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Lead Magnet Funnel Banner */}
      <section className="mx-auto max-w-6xl px-5 py-6">
        <div className="rounded-2xl border border-[#C8A253]/40 bg-gradient-to-r from-[#171923] via-[#1C1A16] to-[#12141B] p-8 md:p-10">
          <div className="grid items-center gap-8 md:grid-cols-3">
            <div className="md:col-span-2">
              <div className="text-xs font-bold tracking-widest text-[#E8C97A]">FREE COLLECTOR&apos;S DOWNLOAD</div>
              <h2 className="font-serif-display mt-2 text-2xl font-bold md:text-3xl">
                Get the Illustrated First Age Compendium (PDF) + 10 HD Wallpapers
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#CFCAC0]">
                Character dossiers for Melkor, Fëanor, Galadriel, Fingolfin, Lúthien, and Manwë, chronological watch guide, plus 10 ultra-crisp desktop wallpapers — delivered instantly.
              </p>
            </div>
            <div className="flex md:justify-end">
              <Link
                href="/free-guide"
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#C8A253] px-6 py-4 text-sm font-bold text-[#0B0C10] hover:bg-[#E8C97A] md:w-auto"
              >
                Unlock Free Download →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SEO Lore Wiki Guides */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="text-xs font-bold tracking-widest text-[#C8A253]">FIRST AGE LORE WIKI</div>
        <h2 className="font-serif-display mt-1 text-3xl font-bold">Deep-Dive Guides &amp; Timelines</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {LORE_ARTICLES.map((a) => (
            <Link
              key={a.slug}
              href={`/lore/${a.slug}`}
              className="group overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] transition hover:border-[#C8A253]/60"
            >
              <div className="aspect-[16/10] overflow-hidden bg-black">
                <img src={a.image} alt={a.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              </div>
              <div className="p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">
                  {a.category} · {a.readTime}
                </div>
                <h3 className="font-serif-display mt-2 text-lg font-bold leading-snug group-hover:text-[#E8C97A]">
                  {a.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#A6A298]">{a.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Built-in Membership Preview */}
      <section className="border-y border-[#252836] bg-[#0F1117] py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="text-center">
            <div className="text-xs font-bold tracking-widest text-[#C8A253]">CHRONICLES OF ARDA · INNER CIRCLE</div>
            <h2 className="font-serif-display mt-2 text-3xl font-bold">Support the Series &amp; Unlock the Vault</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-[#A6A298]">
              Join directly on our website today — and once YouTube Channel Memberships unlock, your perks sync seamlessly across both.
            </p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {MEMBERSHIP_TIERS.map((t) => (
              <div
                key={t.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 ${
                  t.featured
                    ? "border-[#C8A253] bg-[#171923] shadow-xl shadow-[#C8A253]/10"
                    : "border-[#252836] bg-[#12141B]"
                }`}
              >
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#E8C97A]">{t.badge}</div>
                  <h3 className="font-serif-display mt-1 text-2xl font-bold">{t.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-[#F4EFE6]">${t.priceMonthly}</span>
                    <span className="text-xs text-[#A6A298]">/month</span>
                  </div>
                  <ul className="mt-5 space-y-2.5 text-xs leading-relaxed text-[#CFCAC0]">
                    {t.perks.map((p) => (
                      <li key={p}>✦ {p}</li>
                    ))}
                  </ul>
                </div>
                <Link
                  href={`/membership?tier=${t.id}`}
                  className={`mt-6 block rounded-xl py-3 text-center text-xs font-bold ${
                    t.featured
                      ? "bg-[#C8A253] text-[#0B0C10] hover:bg-[#E8C97A]"
                      : "border border-[#2C3042] text-[#F4EFE6] hover:border-[#C8A253]"
                  }`}
                >
                  Choose {t.name}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Merch Showcase */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold tracking-widest text-[#C8A253]">OFFICIAL COLLECTION</div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold">Apparel, Starlight Jewelry &amp; Fine Art</h2>
          </div>
          <a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#E8C97A] hover:underline">
            Visit Full Shopify Store →
          </a>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 md:grid-cols-4">
          {MERCH_ITEMS.slice(0, 4).map((m) => (
            <a
              key={m.title}
              href={m.url}
              target="_blank"
              rel="noreferrer"
              className="group overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] hover:border-[#C8A253]/60"
            >
              <div className="aspect-square overflow-hidden bg-[#0E0F14]">
                <img src={m.image} alt={m.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              </div>
              <div className="p-4">
                <div className="text-[10px] uppercase tracking-wider text-[#C8A253]">{m.category}</div>
                <div className="mt-1 text-sm font-semibold text-[#F4EFE6] group-hover:text-[#E8C97A]">{m.title}</div>
                <div className="mt-1.5 text-xs font-bold text-[#CFCAC0]">{m.price}</div>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
