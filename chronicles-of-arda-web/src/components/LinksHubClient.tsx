"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const FEATURED_LINKS = [
  {
    id: "giveaway_artbook",
    badge: "FREE DOWNLOAD + 1K GIVEAWAY",
    title: "Claim Your FREE 17-Page Illustrated First Age Art Book",
    subtitle: "Instant PDF download + free worldwide entry to win Obsidian & Gold Hoodies & Starlight Pendants",
    href: "/giveaway",
    internal: true,
    highlight: true,
  },
  {
    id: "yt_part1a",
    badge: "FULL ANIMATED SERIES · EPISODE 1",
    title: "Watch The Silmarillion Illustrated — Part 1A (Ainulindalë)",
    subtitle: "Start from the Music of Creation before the Sun, Moon, or Middle-earth existed",
    href: "https://youtu.be/tN6g2emuL1U",
    internal: false,
    highlight: false,
  },
  {
    id: "yt_galadriel",
    badge: "FLAGSHIP DOCUMENTARY",
    title: "Galadriel's Complete 8,300-Year History: Valinor to Lothlórien",
    subtitle: "Why she refused Fëanor 3 times, crossed the Grinding Ice & passed the final Ring test",
    href: "https://youtu.be/AWxWq-Bu0I4",
    internal: false,
    highlight: false,
  },
  {
    id: "elvish_academy",
    badge: "INTERACTIVE · FREE",
    title: "Learn Real Quenya, Sindarin & Khuzdul Elvish Free",
    subtitle: "Gamified 8-Language Tolkien Academy with audio pronunciation, XP streaks & battle cries",
    href: "/languages",
    internal: true,
    highlight: false,
  },
  {
    id: "interactive_atlas",
    badge: "6 AGES · 26 BOOKS · MINI-GAMES",
    title: "Explore the Interactive Arda Atlas, Bloodlines & Tolkien Letters",
    subtitle: "Dive into every First-to-Fourth Age realm, duel quiz & Letter #246 breakdown",
    href: "/universe",
    internal: true,
    highlight: false,
  },
  {
    id: "shopify_merch",
    badge: "OFFICIAL MERCH STORE",
    title: "Shop Chronicles of Arda Apparel, Hoodies & Museum Art Prints",
    subtitle: "Two Trees of Valinor, Fingolfin, Lúthien & Starlight jewelry — ships worldwide",
    href: "https://shop.chroniclesofarda.com",
    internal: false,
    highlight: false,
  },
  {
    id: "yt_gandalf_ring",
    badge: "MOST DEBATED LORE",
    title: "What If Gandalf Claimed the One Ring? (Tolkien's Letter #246)",
    subtitle: "Why Tolkien wrote that Ring-Lord Gandalf would have been far worse than Sauron",
    href: "https://youtu.be/YGY_2sVEaoU",
    internal: false,
    highlight: false,
  },
  {
    id: "podcast_rss",
    badge: "AUDIO CHRONICLE · FREE",
    title: "Listen to the Audio Podcast Feed (11 Full Episodes)",
    subtitle: "Original Valinor orchestral score & narration for sleep, commutes & deep lore study",
    href: "https://studio.chroniclesofarda.com/podcast/feed.xml",
    internal: false,
    highlight: false,
  },
];

const SOCIALS = [
  { name: "YouTube", href: "https://www.youtube.com/@ChroniclesOfArdaTV" },
  { name: "TikTok", href: "https://www.tiktok.com/@chroniclesofardatv" },
  { name: "Instagram", href: "https://www.instagram.com/chroniclesofardatv/" },
  { name: "X / Twitter", href: "https://x.com/ChroniclesArda" },
  { name: "Bluesky", href: "https://bsky.app/profile/chroniclesofarda.bsky.social" },
  { name: "Pinterest", href: "https://www.pinterest.com/chroniclesofarda/" },
  { name: "Facebook", href: "https://www.facebook.com/ChroniclesOfArdaTV" },
];

export function LinksHubClient() {
  const [utm, setUtm] = useState({ source: "direct", medium: "bio", campaign: "links_hub" });

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const info = {
      source: sp.get("utm_source") || "direct",
      medium: sp.get("utm_medium") || "bio",
      campaign: sp.get("utm_campaign") || "links_hub",
    };
    setUtm(info);
    try {
      localStorage.setItem("arda_utm", JSON.stringify(info));
    } catch {
      // ignore storage errors
    }
    fetch("/api/utm-click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...info, targetId: "page_view", path: "/links" }),
    }).catch(() => null);
  }, []);

  function trackClick(targetId: string) {
    fetch("/api/utm-click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...utm, targetId, path: "/links" }),
      keepalive: true,
    }).catch(() => null);
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:py-14">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 h-24 w-24 overflow-hidden rounded-full border-2 border-[#D4AF6A] shadow-[0_0_32px_rgba(212,175,106,0.3)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://studio.chroniclesofarda.com/public/media/branding/social/social_avatar_1080x1080.jpg"
            alt="Chronicles of Arda"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="font-serif-display text-xs uppercase tracking-[0.26em] text-[#D4AF6A]">
          J.R.R. Tolkien&apos;s Legendarium · Cinema &amp; Lore
        </div>
        <h1 className="font-serif-display mt-2 text-2xl font-semibold tracking-[0.08em] text-[#F7F1E4] sm:text-3xl">
          CHRONICLES OF ARDA
        </h1>
        <p className="font-book mx-auto mt-2 max-w-md text-base italic text-[#BFB5A3]">
          Animating The Silmarillion &amp; First Age Lore · Free Illustrated Art Book · 8-Language Elvish Academy
        </p>
      </div>

      <div className="flex flex-col gap-3.5">
        {FEATURED_LINKS.map((item) => {
          const baseCls = item.highlight
            ? "block rounded-xl border border-[#E2BE78] bg-gradient-to-br from-[#2B2212] via-[#17130D] to-[#120F0B] p-4 shadow-[0_10px_34px_rgba(212,175,106,0.22)] transition hover:scale-[1.01] hover:border-[#F6DC9D]"
            : "block rounded-xl border border-[#2F281E] bg-[#12100C]/95 p-4 transition hover:scale-[1.01] hover:border-[#C8A15A]/70 hover:bg-[#19150F]";
          const inner = (
            <div className="flex items-start justify-between gap-3">
              <div>
                <div
                  className={`font-serif-display text-[10px] font-semibold uppercase tracking-[0.16em] ${
                    item.highlight ? "text-[#F2D28B]" : "text-[#C8A15A]"
                  }`}
                >
                  {item.badge}
                </div>
                <div className="mt-1 text-[15px] font-semibold leading-snug text-[#F8F3E8]">{item.title}</div>
                <div className="mt-1 text-xs leading-relaxed text-[#A89E8D]">{item.subtitle}</div>
              </div>
              <span className="mt-1 shrink-0 text-sm text-[#D4AF6A]">↗</span>
            </div>
          );

          if (item.internal) {
            return (
              <Link
                key={item.id}
                href={`${item.href}?utm_source=${encodeURIComponent(utm.source)}&utm_medium=${encodeURIComponent(utm.medium)}&utm_campaign=${encodeURIComponent(item.id)}`}
                onClick={() => trackClick(item.id)}
                className={baseCls}
              >
                {inner}
              </Link>
            );
          }
          return (
            <a
              key={item.id}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackClick(item.id)}
              className={baseCls}
            >
              {inner}
            </a>
          );
        })}
      </div>

      <div className="mt-8 border-t border-[#262018] pt-6 text-center">
        <div className="font-serif-display mb-3 text-[10px] uppercase tracking-[0.22em] text-[#8E8474]">
          Follow the Chronicle Everywhere
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {SOCIALS.map((s) => (
            <a
              key={s.name}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackClick(`social_${s.name.toLowerCase()}`)}
              className="rounded-full border border-[#342C20] bg-[#14110D] px-3.5 py-1.5 text-xs font-medium text-[#E5DAC5] transition hover:border-[#D4AF6A] hover:text-[#F6DC9D]"
            >
              {s.name}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
