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
