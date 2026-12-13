#!/usr/bin/env python3
"""
Shopify Store Optimization Pack Generator (Rounds S16-S20)
Parses MERCH_ITEMS from chronicles-of-arda-web/src/lib/content.ts and generates:
  - SEO-optimized Shopify product titles, meta descriptions, and tags
  - Auto-applied ARDA15 + UTM link matrix for YouTube, Shorts, TikTok, Instagram, Pinterest, Newsletter
  - 3 High-AOV Bundle blueprints (First Age Trio, Loremaster Study Set, Part V Premiere Pack)
  - 3-step Abandoned Cart & Post-Purchase Giveaway Ticket email flows
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT_TS = ROOT / "chronicles-of-arda-web/src/lib/content.ts"
OUT_PATH = ROOT / "exports/shopify_optimization_pack.json"
SHOPIFY = "https://shop.chroniclesofarda.com"


def parse_merch_items() -> list[dict]:
    txt = CONTENT_TS.read_text(encoding="utf-8")
    m = re.search(r"export const MERCH_ITEMS[^=]*=\s*\[(.*?)\n\];", txt, re.S)
    if not m:
        return []
    block = m.group(1)
    items = []
    for obj in re.split(r"\n\s*\},\s*\n\s*\{", block):
        def get_field(k: str) -> str:
            fm = re.search(rf'{k}:\s*"([^"]*)"', obj)
            return fm.group(1) if fm else ""
        title = get_field("title")
        if title:
            items.append({
                "title": title,
                "price": get_field("price"),
                "category": get_field("category"),
                "url": f"{SHOPIFY}/discount/ARDA15",
                "badge": get_field("badge"),
                "giveawayBonus": get_field("giveawayBonus"),
            })
    return items


def main():
    items = parse_merch_items()
    seo_catalog = []
    for idx, it in enumerate(items, 1):
        slug = re.sub(r"[^a-z0-9]+", "-", it["title"].lower()).strip("-")[:48]
        seo_catalog.append({
            "sku": f"ARDA-{idx:03d}",
            "title": it["title"],
            "seoTitle": f"{it['title']} — Official First Age Tolkien Collector Merch | Chronicles of Arda",
            "seoDescription": f"Shop the {it['title']} ({it['price']}). Regional US/EU/UK shipping, 30-day guarantee, 15% off with ARDA15 & {it['giveawayBonus'] or '+25 Giveaway Tickets'}.",
            "tags": ["chronicles-of-arda", "silmarillion", "first-age", "tolkien-gift", it["category"].lower().replace(" ", "-"), "arda15"],
            "autoDiscountLinks": {
                "youtube_desc": f"{SHOPIFY}/discount/ARDA15?utm_source=youtube&utm_medium=video_desc&utm_campaign=part5_launch&utm_content={slug}",
                "shorts_pinned": f"{SHOPIFY}/discount/ARDA15?utm_source=youtube_shorts&utm_medium=pinned_comment&utm_campaign=part5_launch&utm_content={slug}",
                "tiktok_bio": f"{SHOPIFY}/discount/ARDA15?utm_source=tiktok&utm_medium=bio_link&utm_campaign=arda15_launch&utm_content={slug}",
                "instagram_story": f"{SHOPIFY}/discount/ARDA15?utm_source=instagram&utm_medium=story_sticker&utm_campaign=arda15_launch&utm_content={slug}",
                "pinterest_pin": f"{SHOPIFY}/discount/ARDA15?utm_source=pinterest&utm_medium=rich_pin&utm_campaign=arda15_launch&utm_content={slug}",
            },
        })

    pack = {
        "store": SHOPIFY,
        "discountCode": "ARDA15",
        "discountPercent": 15,
        "freeShippingThresholdUsd": 100,
        "productCount": len(seo_catalog),
        "seoCatalog": seo_catalog,
        "bundles": [
            {"id": "first_age_trio", "name": "The First Age Collector's Trio (Hoodie + Pendant + Desk Mat)", "targetAovUsd": 139, "giveawayTickets": 175, "discountPct": 22},
            {"id": "loremaster_study", "name": "Loremaster's Study Set (Desk Mat + Mug + Gallery Print)", "targetAovUsd": 79, "giveawayTickets": 75, "discountPct": 18},
            {"id": "part5_premiere_pack", "name": "Beren & Lúthien Part V Premiere Pack (Hoodie + 300 DPI Poster Vault)", "targetAovUsd": 84, "giveawayTickets": 100, "discountPct": 20},
        ],
        "emailAutomations": {
            "abandonedCart": [
                {"delayHours": 1, "subject": "Your First Age treasure is waiting (+ 15% OFF locked)", "cta": f"{SHOPIFY}/discount/ARDA15?utm_source=email&utm_medium=abandoned_1h"},
                {"delayHours": 24, "subject": "Don't miss +100 Monthly Collector Vault Giveaway tickets", "cta": f"{SHOPIFY}/discount/ARDA15?utm_source=email&utm_medium=abandoned_24h"},
                {"delayHours": 72, "subject": "Final call: ARDA15 saves 15% on your Chronicles of Arda piece", "cta": f"{SHOPIFY}/discount/ARDA15?utm_source=email&utm_medium=abandoned_72h"},
            ],
            "postPurchase": [
                {"delayHours": 0, "subject": "Order confirmed! Claim your +25–100 Giveaway Tickets + Free 17-Page Art Book", "cta": "https://chroniclesofarda.com/giveaway?utm_source=shopify&utm_medium=post_purchase"},
                {"delayDays": 10, "subject": "How does your First Age piece look? Share for +50 bonus Vault entries", "cta": "https://chroniclesofarda.com/shop?utm_source=shopify&utm_medium=review_request"},
            ],
        },
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(pack, indent=2), encoding="utf-8")
    print(f"Shopify Optimization Pack generated: {OUT_PATH} ({len(seo_catalog)} SKUs, 3 bundles, 5 automated flows)")


if __name__ == "__main__":
    main()
