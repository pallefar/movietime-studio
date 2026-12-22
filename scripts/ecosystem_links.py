"""
Single source of truth for Chronicles of Arda links across all YouTube videos,
Shorts, Bridge episodes, Sleep Marathons, and future Parts IV-IX.
"""

SITE_URL = "https://chroniclesofarda.com"
SHOP_URL = "https://shop.chroniclesofarda.com"
GIVEAWAY_URL = "https://chroniclesofarda.com/giveaway"
FREE_GUIDE_URL = "https://chroniclesofarda.com/free-guide"
LANGUAGES_URL = "https://chroniclesofarda.com/languages"
UNIVERSE_URL = "https://chroniclesofarda.com/universe"
GAMES_URL = "https://chroniclesofarda.com/games"
CANON_URL = "https://chroniclesofarda.com/canon"
SUB_URL = "https://www.youtube.com/@ChroniclesOfArdaTV?sub_confirmation=1"
PLAYLIST_URL = "https://www.youtube.com/playlist?list=PLZKDzNUQJEVY"

SERIES_LINKS = f"""🎬 WATCH THE COMPLETE ILLUSTRATED SERIES:
• Part 1A (Creation of Arda): https://youtu.be/tN6g2emuL1U
• Part 1B (The Two Trees & Dwarves): https://youtu.be/H4-16R375VQ
• Part 2A (Awakening of the Elves): https://youtu.be/-5O4ggfSyQU
• Part 2B (Fëanor & The Silmarils): https://youtu.be/NFRji8Hzvq4
• Part 3A (Oath of Fëanor & First Kinslaying): https://youtu.be/J90DeyDUs5Q
• Part 3B (Sun, Moon & Mortal Men): https://youtu.be/QU69sfNdflQ
• Part 3C (Death of Fëanor & Return of the Noldor): https://youtu.be/ofrKNpKxs6M
• Part 4A (Hidden City of Gondolin & Beleriand): https://youtu.be/jPDPye9BqSo
• Part 4B (Curse of Maeglin & Coming of Men): https://youtu.be/r8ZqjwglGn4
• Part 4C (Fingolfin vs. Morgoth: Fall of the High King): https://youtu.be/ltoD0B0b1UU
• Part 5A (Beren & Lúthien: Quest of the Silmaril): https://youtu.be/lWfAHZZ_LIY
• Part 5B (Sauron vs. Finrod & Morgoth's Throne): https://youtu.be/_h6BHNOO7lk
• Part 5C (Nírnaeth Arnoediad: Unnumbered Tears): https://youtu.be/3y6PQiePLx4
• Part 6A (Túrin in Doriath, Amon Rûdh & Beleg): https://youtu.be/1_2ViEDWM0g
• Part 6B (Black Sword & Fall of Nargothrond): https://youtu.be/nU2_45hulUs
• Part 6C (Nienor, Glaurung & Fate of Gurthang): https://youtu.be/ExSCfwOYBLE
• Part 7A (Ruin of Doriath & The Nauglamír): https://youtu.be/5pPhSyvTeYY
• Part 7B (Tuor & The Fall of Gondolin): https://youtu.be/VxDIOz57sAE
• Part 7C (Voyage of Eärendil & War of Wrath): https://youtu.be/nS-84aOe_hw
• Part 8A (Rise of Númenor & Ban of the Valar): https://youtu.be/Hq5p2eiWDQw
• Part 8B (Ar-Pharazôn, Captive Sauron & Nimloth): https://youtu.be/Fhqf62XbNmc
• Part 8C (Great Armament & Drowning of Númenor): https://youtu.be/g7VuuKZdVEY
• 3-Hour Sleep & Study Edition: https://youtu.be/LuJ-OlYzOlI
• Full Series Playlist: {PLAYLIST_URL}"""

MARKER = "━━━ EXPLORE CHRONICLES OF ARDA ━━━"

SHOP_DISCOUNT_URL = f"{SHOP_URL}/discount/ARDA15"


def build_utm_link(base_url: str, source: str, medium: str, campaign: str = "part5_launch", content: str = "") -> str:
    sep = "&" if "?" in base_url else "?"
    parts = [f"utm_source={source}", f"utm_medium={medium}", f"utm_campaign={campaign}"]
    if content:
        parts.append(f"utm_content={content}")
    return f"{base_url}{sep}{'&'.join(parts)}"


LONG_FORM_FOOTER = f"""

{MARKER}
🎁 MONTHLY $500+ COLLECTOR GIVEAWAY (Free Worldwide Entry — Win Hoodies & Starlight Jewelry!):
{build_utm_link(GIVEAWAY_URL, 'youtube', 'video_desc', 'evergreen_funnel')}

📖 FREE 17-Page Illustrated First Age Art Book + 10 HD Wallpapers:
{build_utm_link(FREE_GUIDE_URL, 'youtube', 'video_desc', 'evergreen_funnel')}

🗺️ Interactive Tolkien Universe (Atlas of Arda, Bloodlines & Music of the Ainur):
{build_utm_link(UNIVERSE_URL, 'youtube', 'video_desc', 'evergreen_funnel')}

🗣️ Learn Elvish & All 8 Tolkien Languages Free (Duolingo-Style Academy):
{build_utm_link(LANGUAGES_URL, 'youtube', 'video_desc', 'evergreen_funnel')}

🎮 Play Daily Arda-dle, Great House Quiz & Loremaster Trial:
{build_utm_link(GAMES_URL, 'youtube', 'video_desc', 'evergreen_funnel')}

📚 Complete 26-Book Tolkien Reading Order & 25 Letters Archive:
{build_utm_link(CANON_URL, 'youtube', 'video_desc', 'evergreen_funnel')}

🛍️ Official Chronicles of Arda Apparel & Starlight Jewelry (Auto-Applied 15% OFF — Code ARDA15):
{build_utm_link(SHOP_DISCOUNT_URL, 'youtube', 'video_desc', 'arda15_launch')}

🔔 Subscribe in 1 Click (Help us reach 10,000 Fellowship members!):
{SUB_URL}
"""

SHORTS_FOOTER = f"""

{MARKER}
🎬 Full Illustrated Silmarillion Series Playlist: {PLAYLIST_URL}
🎁 Enter the Monthly Merch Giveaway + Instant FREE 17-Page Art Book: {build_utm_link(GIVEAWAY_URL, 'youtube_shorts', 'shorts_desc', 'shorts_funnel')}
🛍️ Official Merch (Auto 15% OFF ARDA15): {build_utm_link(SHOP_DISCOUNT_URL, 'youtube_shorts', 'shorts_desc', 'arda15_launch')}
🔔 Subscribe in 1 Click: {SUB_URL}
"""

PINNED_COMMENT_TEMPLATE = f"""🎁 MONTHLY COLLECTOR GIVEAWAY IS LIVE! Win an official First Age Heavyweight Hoodie or Engraved Starlight Crest Necklace (free worldwide shipping) + EVERY entrant gets our 17-Page Illustrated First Age Art Book PDF instantly:
👉 {build_utm_link(GIVEAWAY_URL, 'youtube', 'pinned_comment', 'evergreen_funnel')}

🛍️ Official Merch Store (15% OFF auto-applied with ARDA15): {build_utm_link(SHOP_DISCOUNT_URL, 'youtube', 'pinned_comment', 'arda15_launch')}
🗣️ Free 8-Language Elvish Academy: {build_utm_link(LANGUAGES_URL, 'youtube', 'pinned_comment', 'evergreen_funnel')}"""


def build_pinned_comment(debate_question: str, episode_slug: str = "part5", next_watch_url: str = PLAYLIST_URL) -> str:
    """Build a high-velocity Hour-1 pinned comment combining a Tolkien lore debate question + binge link + funnel CTA."""
    return (
        f"⚔️ LOREMASTER DEBATE: {debate_question}\n"
        f"Drop your verdict below — we pin the sharpest lore breakdown!\n\n"
        f"▶️ Next in the Chronicle: {next_watch_url}\n"
        f"🎁 Free 17-Page Art Book + $500+ Merch Giveaway: {build_utm_link(GIVEAWAY_URL, 'youtube', 'pinned_comment', episode_slug)}\n"
        f"🛍️ 15% OFF Official First Age Merch (ARDA15): {build_utm_link(SHOP_DISCOUNT_URL, 'youtube', 'pinned_comment', episode_slug)}"
    )


def attach_ecosystem_footer(description: str, is_short: bool = False) -> str:
    """Idempotently replace legacy Shopify links and attach the official Chronicles of Arda block."""
    desc = description.replace("https://4hvdmj-rr.myshopify.com", SHOP_URL)
    if MARKER in desc:
        desc = desc.split(MARKER)[0].rstrip()
    footer = SHORTS_FOOTER if is_short else LONG_FORM_FOOTER
    combined = desc.rstrip() + footer
    # YouTube description limit is 5,000 characters
    return combined[:4950]
