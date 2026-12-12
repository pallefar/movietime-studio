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
• 3-Hour Sleep & Study Edition: https://youtu.be/LuJ-OlYzOlI
• Full Series Playlist: {PLAYLIST_URL}"""

MARKER = "━━━ EXPLORE CHRONICLES OF ARDA ━━━"

LONG_FORM_FOOTER = f"""

{MARKER}
🎁 1,000-SUBSCRIBER MERCH GIVEAWAY (Free Worldwide Entry — Win Hoodies & Starlight Jewelry!):
{GIVEAWAY_URL}

📖 FREE 17-Page Illustrated First Age Art Book + 10 HD Wallpapers:
{FREE_GUIDE_URL}

🗺️ Interactive Tolkien Universe (Atlas of Arda, Bloodlines & Music of the Ainur):
{UNIVERSE_URL}

🗣️ Learn Elvish & All 8 Tolkien Languages Free (Duolingo-Style Academy):
{LANGUAGES_URL}

🎮 Play Daily Arda-dle, Great House Quiz & Loremaster Trial:
{GAMES_URL}

📚 Complete 26-Book Tolkien Reading Order & 25 Letters Archive:
{CANON_URL}

🛍️ Official Chronicles of Arda Apparel & Starlight Jewelry:
{SHOP_URL}

🔔 Subscribe in 1 Click (Help us hit 1,000 subs!):
{SUB_URL}
"""

SHORTS_FOOTER = f"""

{MARKER}
🎁 Enter the 1K Merch Giveaway + Instant FREE 17-Page Art Book: {GIVEAWAY_URL}
🗺️ Interactive Tolkien Atlas, 8 Languages & Daily Arda-dle: {SITE_URL}
🛍️ Official Merch & Starlight Jewelry: {SHOP_URL}
🔔 Subscribe in 1 Click: {SUB_URL}
"""

PINNED_COMMENT_TEMPLATE = f"""🎁 1,000-SUBSCRIBER GIVEAWAY IS LIVE! Win an official First Age Heavyweight Hoodie or Engraved Starlight Crest Necklace (free worldwide shipping) + EVERY entrant gets our 17-Page Illustrated First Age Art Book PDF instantly:
👉 {GIVEAWAY_URL}

🗣️ Also try our brand-new FREE Duolingo-style Tolkien Language Academy (Quenya, Sindarin, Khuzdul & Black Speech): {LANGUAGES_URL}
🛍️ Official Merch Store: {SHOP_URL}"""


def attach_ecosystem_footer(description: str, is_short: bool = False) -> str:
    """Idempotently replace legacy Shopify links and attach the official Chronicles of Arda block."""
    desc = description.replace("https://4hvdmj-rr.myshopify.com", SHOP_URL)
    if MARKER in desc:
        desc = desc.split(MARKER)[0].rstrip()
    footer = SHORTS_FOOTER if is_short else LONG_FORM_FOOTER
    combined = desc.rstrip() + footer
    # YouTube description limit is 5,000 characters
    return combined[:4950]
