#!/usr/bin/env python3
"""
20-Round Content Sharing & Viral View-Growth Playbook Generator (G1-G20)
Builds a ready-to-execute cross-platform launch kit (`exports/viral_distribution_playbook.json`)
covering Part 5A/5B/5C and the 3 x 22-Minute Viral Explainers across:
  - YouTube Long-Form (3-variant A/B titles <= 58 chars, 0-15s hooks, 16:00 UTC dual-peak windows, Hour-1 debate comments)
  - YouTube Shorts + TikTok (@chroniclesofardatv) + Instagram Reels + Facebook Reels (4-pillar looping hooks, safe zones)
  - Pinterest Rich Vertical Pins (1000x1500 evergreen search funnel from 180 FLUX.1-dev plates)
  - X (@ChroniclesArda) & Bluesky 5-post illustrated threads (link-in-reply-2 reach protection)
  - Reddit value-first lore breakdowns, Podcast RSS audio syndication, Community Polls, and Email premiere blasts
"""
import json
from pathlib import Path
from ecosystem_links import (
    FREE_GUIDE_URL,
    GIVEAWAY_URL,
    PLAYLIST_URL,
    SHOP_DISCOUNT_URL,
    SITE_URL,
    UNIVERSE_URL,
    build_pinned_comment,
    build_utm_link,
)

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "exports/viral_distribution_playbook.json"

RELEASES = [
    {
        "slug": "01_morgoth_saurons_master",
        "format": "22min_explainer",
        "publishWindowUtc": "Tuesday 16:00 UTC (11:00 EST / 17:00 CET)",
        "abTitles": [
            "Morgoth: The Dark Lord Who Made Sauron Look Weak",
            "Before Sauron: The God Who Broke Middle-earth (Full Lore)",
            "Why Sauron Was ONLY a Servant — The True Dark Lord",
        ],
        "hook0to15s": "Sauron terrified the Third Age with a single ring... yet he knelt in terror before a Dark Lord who shattered two suns and corrupted the very fabric of Middle-earth.",
        "debateQuestion": "Who was the greater threat to Arda's survival — Morgoth's cosmic might or Sauron's cunning?",
        "loreUrl": f"{SITE_URL}/lore/before-sauron-melkor-morgoth",
        "localizationLanguages": ["en", "es", "pt-BR", "de", "fr", "pl"],
    },
    {
        "slug": "02_beings_older_than_sauron",
        "format": "22min_explainer",
        "publishWindowUtc": "Thursday 16:00 UTC (11:00 EST / 17:00 CET)",
        "abTitles": [
            "7 Beings Older (and Scarier) Than Sauron in Tolkien Lore",
            "What Lived in Middle-earth BEFORE Sauron Existed?",
            "The Ancient Entities Even Morgoth Feared (Full Lore)",
        ],
        "hook0to15s": "Long before the Rings of Power, nameless things gnawed beneath Khazad-dûm — and a spider from the Outer Void nearly devoured Morgoth himself.",
        "debateQuestion": "What do you believe Tom Bombadil and Ungoliant truly are in Tolkien's cosmology?",
        "loreUrl": f"{SITE_URL}/lore/gandalf-true-origin-olorin",
        "localizationLanguages": ["en", "es", "pt-BR", "de", "fr", "pl"],
    },
    {
        "slug": "03_untold_life_of_galadriel",
        "format": "22min_explainer",
        "publishWindowUtc": "Saturday 16:00 UTC (11:00 EST / 17:00 CET)",
        "abTitles": [
            "Galadriel's 8,000-Year Untold Life Before The Hobbit",
            "Why Fëanor Begged Galadriel for Her Hair (Three Times)",
            "The Real Galadriel: From Valinor's Light to Lothlórien",
        ],
        "hook0to15s": "Before the Sun ever rose, Galadriel stood beneath the Two Trees of Valinor — and refused the greatest craftsman in Elven history three times.",
        "debateQuestion": "Was Galadriel's refusal of the One Ring her greatest triumph, or refusing Fëanor in Valinor?",
        "loreUrl": f"{SITE.URL if hasattr(SITE_URL, 'x') else SITE_URL}/lore/galadriel-8000-year-history",
        "localizationLanguages": ["en", "es", "pt-BR", "de", "fr", "pl"],
    },
    {
        "slug": "part5a_beren_and_luthien",
        "format": "feature_episode",
        "publishWindowUtc": "Tuesday 16:00 UTC (Part V Premiere Wave)",
        "abTitles": [
            "Beren & Lúthien: The Quest That Defied Morgoth (Part 5A)",
            "The Silmarillion Part 5A: Finrod vs. Sauron's Song Battle",
            "How One Mortal & an Elf Stole a Silmaril From Hell",
        ],
        "hook0to15s": "King Thingol demanded an impossible bride-price to doom Beren: cut a burning Silmaril straight from Morgoth's Iron Crown in the deepest pit of Angband.",
        "debateQuestion": "Is Finrod Felagund's magical song-duel against Sauron the most heroic sacrifice in The Silmarillion?",
        "loreUrl": f"{SITE_URL}/lore",
        "localizationLanguages": ["en", "es", "pt-BR", "de", "fr", "pl"],
    },
]


def build_14_day_calendar(releases: list[dict]) -> list[dict]:
    schedule = []
    for day in range(1, 15):
        rel = releases[(day - 1) % len(releases)]
        is_premiere = day in (1, 4, 8, 11)
        schedule.append({
            "day": day,
            "focusSlug": rel["slug"],
            "youtubeLongForm": f"PREMIERE {rel['abTitles'][0]} @ 16:00 UTC + Email Blast (T-15m)" if is_premiere else "Community Tab Poll / End-Screen Binge Audit",
            "shortsAndReels": [
                {"slot": "15:00 UTC", "pillar": "S1 Power-Scale / Hook", "platforms": ["YouTube Shorts", "TikTok @chroniclesofardatv", "Instagram Reels", "Facebook Reels"]},
                {"slot": "20:00 UTC", "pillar": "S2 Emotional / Lore Cliffhanger", "platforms": ["YouTube Shorts", "TikTok @chroniclesofardatv", "Instagram Reels"]},
            ],
            "xAndBlueskyThread": {
                "post1": f"{rel['hook0to15s']} (1/5 🧵)",
                "post2ReplyLink": build_utm_link(rel["loreUrl"], "x_bluesky", "thread_reply2", rel["slug"]),
                "mediaCount": 4,
            },
            "pinterestRichPins": {
                "size": "1000x1500",
                "count": 3,
                "targetUrl": build_utm_link(rel["loreUrl"], "pinterest", "rich_pin", rel["slug"]),
            },
        })
    return schedule


def main():
    enriched = []
    for r in RELEASES:
        assert all(len(t) <= 62 for t in r["abTitles"]), f"Title too long for mobile CTR: {r['abTitles']}"
        enriched.append({
            **r,
            "pinnedComment": build_pinned_comment(r["debateQuestion"], r["slug"], PLAYLIST_URL),
            "utmFunnel": {
                "youtubeToFreeGuide": build_utm_link(FREE_GUIDE_URL, "youtube", "video_desc", r["slug"]),
                "youtubeToGiveaway": build_utm_link(GIVEAWAY_URL, "youtube", "pinned_comment", r["slug"]),
                "youtubeToShop15": build_utm_link(SHOP_DISCOUNT_URL, "youtube", "video_desc", r["slug"]),
                "shortsToUniverse": build_utm_link(UNIVERSE_URL, "youtube_shorts", "pinned_comment", r["slug"]),
                "tiktokBio": build_utm_link(f"{SITE_URL}/links", "tiktok", "bio", r["slug"]),
            },
        })

    playbook = {
        "version": "2.10.23",
        "strategyPillars": 20,
        "dualPeakUploadWindowUtc": "16:00 UTC (Tue/Thu/Sat — captures US midday + EU/UK evening)",
        "safeZones": {
            "tiktok": "Keep bottom 22% and right 16% clear of captions/UI",
            "instagramReels": "Keep bottom 20% and right 18% clear",
            "youtubeShorts": "Keep top 12% and bottom 18% clear; always link Related Long-Form Video",
        },
        "podcastRssFeed": "https://studio.chroniclesofarda.com/podcast/feed.xml",
        "releases": enriched,
        "calendar14Day": build_14_day_calendar(enriched),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(playbook, indent=2), encoding="utf-8")
    print(f"Viral Distribution Playbook generated: {OUT_PATH} ({len(enriched)} releases, {len(playbook['calendar14Day'])}-day 56-touchpoint calendar)")


if __name__ == "__main__":
    main()
