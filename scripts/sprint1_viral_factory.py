#!/usr/bin/env python3
"""
Sprint 1 Viral Factory — Zero GPU (100% CPU Kokoro-82M + Edge TTS + FFmpeg)
Builds:
  1. 3-Variant Viral A/B/C Thumbnails (1280x720) for all 4 Wave 2 flagship videos
  2. Flagship Deep-Dive Documentary #1 (Galadriel's 8,300-Year Complete History)
  3. Wave 2 Mainstream LOTR Bridges (#4 Gandalf Ring, #5 Tom Bombadil, #6 The New Shadow)
  4. Global Multi-Language Viral Shorts Kit: 5 Viral Correction Shorts x 3 Languages (EN, ES, PT-BR) = 15 MP4s
     ready for YouTube Shorts, TikTok, and Instagram Reels!
"""
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from explainer_studio_engine import build_explainer  # noqa: E402
from ecosystem_links import GIVEAWAY_URL, LANGUAGES_URL, SHOP_URL, SITE_URL, attach_ecosystem_footer  # noqa: E402

PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
REL = ROOT / "data/projects" / PROJ_ID / "youtube_release"
EXPLAINERS_DIR = REL / "explainers"
THUMBS_DIR = REL / "viral_thumbnails_wave2"
GLOBAL_SHORTS_DIR = REL / "global_shorts_kit"
BRAIN = Path("/Users/te451223/.gemini/antigravity/brain/2b860132-05c0-44b2-9b19-49bc5c07a39c")

EXPLAINERS_DIR.mkdir(parents=True, exist_ok=True)
THUMBS_DIR.mkdir(parents=True, exist_ok=True)
GLOBAL_SHORTS_DIR.mkdir(parents=True, exist_ok=True)

FONT_IMPACT = "/System/Library/Fonts/Supplemental/Impact.ttf"


def impact_font(sz: int):
    return ImageFont.truetype(FONT_IMPACT, sz) if os.path.exists(FONT_IMPACT) else ImageFont.load_default()


def draw_stroke(draw, xy, text, font, fill, stroke=(7, 6, 8), sw=11):
    x, y = xy
    draw.text((x + 6, y + 8), text, font=font, fill=(0, 0, 0, 225))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=sw, stroke_fill=stroke)


def make_ab_thumbnail(bg_path: Path, pill: str, pill_col: tuple, l1: str, l2: str, l2_col: tuple, out_jpg: Path):
    im = Image.open(bg_path).convert("RGB")
    scale = max(1280 / im.width, 720 / im.height)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
    im = im.crop(((im.width - 1280) // 2, (im.height - 720) // 2, (im.width + 1280) // 2, (im.height + 720) // 2))
    im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.22)).enhance(1.18).convert("RGBA")

    # Smooth separate left & bottom obsidian gradients (zero seam!)
    ov_l = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    dl = ImageDraw.Draw(ov_l)
    for x in range(740):
        a = int(165 * max(0.0, (740 - x) / 740.0) ** 1.55)
        dl.line([(x, 0), (x, 720)], fill=(7, 6, 5, a))
    im = Image.alpha_composite(im, ov_l)

    ov_b = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    db = ImageDraw.Draw(ov_b)
    for y in range(360, 720):
        a = int(195 * max(0.0, (y - 360) / 360.0) ** 1.45)
        db.line([(0, y), (1280, y)], fill=(7, 6, 5, a))
    im = Image.alpha_composite(im, ov_b)
    d = ImageDraw.Draw(im)

    # Top-left pill badge
    f_pill = impact_font(42)
    pb = d.textbbox((0, 0), pill, font=f_pill)
    pw = (pb[2] - pb[0]) + 46
    d.rounded_rectangle([46, 44, 46 + pw, 112], radius=12, fill=(*pill_col, 255))
    ptxt = (10, 10, 12, 255) if sum(pill_col) > 390 else (255, 255, 255, 255)
    d.text((69, 52), pill, font=f_pill, fill=ptxt)

    # Big 2-line punchy headline in lower-left quadrant (keeps right subject hero completely clear!)
    f_l1 = impact_font(112 if len(l1) <= 13 else 94)
    f_l2 = impact_font(118 if len(l2) <= 13 else 96)
    draw_stroke(d, (46, 448), l1, f_l1, (255, 250, 240), (7, 6, 8), 10)
    draw_stroke(d, (46, 566), l2, f_l2, l2_col, (7, 6, 8), 10)

    im.convert("RGB").save(out_jpg, "JPEG", quality=94)


def build_all_thumbnails():
    jobs = [
        # Documentary #1 — Galadriel
        (BRAIN / "galadriel_valinor_thumbnail_1796936862741.jpg", "doc1_galadriel_A.jpg", "8,300 YEARS OLD", (228, 185, 92), "GALADRIEL'S", "UNTOLD STORY", (255, 214, 102)),
        (BRAIN / "galadriel_valinor_thumbnail_1796936862741.jpg", "doc1_galadriel_B.jpg", "THE SILMARILLION", (198, 42, 34), "OLDER THAN", "THE SUN", (255, 214, 102)),
        (BRAIN / "galadriel_valinor_thumbnail_1796936862741.jpg", "doc1_galadriel_C.jpg", "WHY SHE REFUSED", (228, 185, 92), "THE REBEL", "OF VALINOR", (255, 110, 88)),
        # Bridge #4 — What If Gandalf Claimed the One Ring?
        (BRAIN / "gandalf_ring_thumbnail_bg_1796936863943.jpg", "bridge4_gandalf_ring_A.jpg", "LETTER #246", (208, 42, 34), "WORSE THAN", "SAURON", (255, 204, 78)),
        (BRAIN / "gandalf_ring_thumbnail_bg_1796936863943.jpg", "bridge4_gandalf_ring_B.jpg", "WHAT IF?", (228, 185, 92), "IF GANDALF", "TOOK THE RING", (255, 92, 68)),
        (BRAIN / "gandalf_ring_thumbnail_bg_1796936863943.jpg", "bridge4_gandalf_ring_C.jpg", "TOLKIEN'S ANSWER", (208, 42, 34), "A RIGHTEOUS", "DARK LORD", (255, 214, 102)),
        # Bridge #5 — Who Is Tom Bombadil Really?
        (BRAIN / "tom_bombadil_thumbnail_bg_v2_1796936881624.jpg", "bridge5_bombadil_A.jpg", "OLDER THAN MORGOTH", (228, 185, 92), "IMMUNE TO", "THE ONE RING", (255, 214, 102)),
        (BRAIN / "tom_bombadil_thumbnail_bg_v2_1796936881624.jpg", "bridge5_bombadil_B.jpg", "SOLVED BY LETTERS", (46, 134, 88), "WHO IS", "TOM BOMBADIL?", (255, 224, 120)),
        (BRAIN / "tom_bombadil_thumbnail_bg_v2_1796936881624.jpg", "bridge5_bombadil_C.jpg", "TOLKIEN ENIGMA", (208, 42, 34), "NOT EVEN", "SAURON KNEW", (255, 214, 102)),
        # Bridge #6 — The New Shadow
        (BRAIN / "new_shadow_citadel_thumbnail_1796936863576.jpg", "bridge6_new_shadow_A.jpg", "ABANDONED SEQUEL", (208, 42, 34), "TOO DARK", "TO FINISH", (255, 198, 78)),
        (BRAIN / "new_shadow_citadel_thumbnail_1796936863576.jpg", "bridge6_new_shadow_B.jpg", "105 YEARS LATER", (228, 185, 92), "THE LOST", "LOTR SEQUEL", (255, 92, 68)),
        (BRAIN / "new_shadow_citadel_thumbnail_1796936863576.jpg", "bridge6_new_shadow_C.jpg", "FOURTH AGE", (208, 42, 34), "THE NEW", "SHADOW", (255, 214, 102)),
    ]
    for bg, fn, pill, pcol, l1, l2, l2c in jobs:
        if bg.exists():
            make_ab_thumbnail(bg, pill, pcol, l1, l2, l2c, THUMBS_DIR / fn)
    print(f"Built {len(jobs)} viral 3-variant A/B/C thumbnails in {THUMBS_DIR}", flush=True)


LONG_FORM_SPECS = [
    {
        "slug": "bridge4_gandalf_one_ring",
        "title": "What If Gandalf Had Claimed the One Ring? (Tolkien's Terrifying Answer in Letter #246)",
        "outDir": str(EXPLAINERS_DIR),
        "lang": "en-gb",
        "format": "16x9",
        "enableMusic": True,
        "debateQuestion": "Would you rather live under Sauron's brutal iron tyranny, or under Ring-Lord Gandalf's 'righteous' total control?",
        "tags": ["Gandalf", "One Ring", "Tolkien Letter 246", "Lord of the Rings", "Sauron", "Tolkien Lore", "The Silmarillion"],
        "description": (
            "Almost every Lord of the Rings fan thinks Gandalf with the One Ring would just become another fiery tyrant like Sauron. "
            "In Letter #246 (1963), J.R.R. Tolkien revealed the truth — and it is far more terrifying: Ring-Lord Gandalf would have been FAR WORSE than Sauron.\n\n"
            "CHAPTERS:\n"
            "00:00 Why Gandalf Refused in Terror\n"
            "00:40 Olórin vs. Mairon — Equal in Cosmic Rank\n"
            "01:35 Letter #246 — The Tyranny of Goodness\n"
            "02:35 Why He Trusted the Hobbits Instead\n\n"
            "▶️ WATCH PART 1A (AINULINDALË & VALAQUENTA): https://youtu.be/tN6g2emuL1U"
        ),
        "segments": [
            {
                "chapterLabel": "THE FORBIDDEN QUESTION",
                "headline": "Even Worse Than Sauron Himself",
                "subline": "TOLKIEN'S OWN ANSWER IN LETTER #246",
                "sourceTag": "part1a",
                "plateTag": "timeless_halls",
                "narration": (
                    "Almost every Lord of the Rings fan assumes that if Gandalf had taken the One Ring from Frodo in Bag End, "
                    "he would simply become another Dark Lord like Sauron — cruel, fiery, and tyrannical. "
                    "But in September 1963, J.R.R. Tolkien wrote a chilling private letter known as Letter 246 answering this exact question. "
                    "And Tolkien's answer is far more terrifying than anything Peter Jackson could put on screen: "
                    "Gandalf with the One Ring would not merely have replaced Sauron. He would have become far worse."
                ),
            },
            {
                "chapterLabel": "PART I · EQUAL IN COSMIC STATURE",
                "headline": "Could Gandalf Actually Master the One Ring?",
                "subline": "OLÓRIN VS. MAIRON · TWO MAIAR OF VALINOR",
                "sourceTag": "part1b",
                "plateTag": "valinor",
                "quoteText": "Of the others only Gandalf might be expected to master him — being an emissary of the Powers and a creature of the same order.",
                "quoteSource": "J.R.R. Tolkien · Letter #246 (1963)",
                "narration": (
                    "To understand why, remember what Gandalf actually is. Neither Aragorn, nor Elrond, nor even Galadriel could have "
                    "wrested full ownership of the Ring away from Sauron in a direct duel of wills. Why? Because Sauron is not a mortal king — "
                    "he is a Maia, an immortal angelic spirit older than the world. Gandalf, known in Valinor as Olórin, is a Maia of the exact same cosmic rank. "
                    "In Letter 246, Tolkien explicitly states that Gandalf is the only being in Middle-earth capable of claiming the Ring "
                    "and truly breaking Sauron's ownership over it — destroying Sauron's power just as completely as throwing the Ring into Mount Doom."
                ),
            },
            {
                "chapterLabel": "PART II · THE TYRANNY OF GOODNESS",
                "headline": "Why a Righteous Dark Lord Is Unstoppable",
                "subline": "WHEN PITY BECOMES ABSOLUTE DOMINION",
                "sourceTag": "part2b",
                "plateTag": "iron_crown",
                "quoteText": "Gandalf as Ring-Lord would have been far worse than Sauron. He would have remained 'righteous', but self-righteous... He would have made good detestable.",
                "quoteSource": "J.R.R. Tolkien · Letter #246",
                "narration": (
                    "Here is the nightmare Tolkien lays bare. Under Sauron, evil is unmistakable — chains, ash, whips, and shadow. "
                    "People know Sauron is evil, so hope and rebellion never die in the human heart. "
                    "Under Ring-Lord Gandalf, evil would wear the mask of mercy. Driven by Narya and his ancient compassion, "
                    "Gandalf would enforce peace by force, erase poverty by stripping away free will, and outlaw sorrow by banning choice itself. "
                    "As Tolkien wrote, Gandalf would make good detestable — turning virtue itself into a glittering prison where nobody could even remember why freedom mattered."
                ),
            },
            {
                "chapterLabel": "PART III · THE WISDOM OF OLÓRIN",
                "headline": "Why He Trusted Two Small Hobbits",
                "subline": "THE LESSON OF NIENNA · HUMILITY OVER POWER",
                "sourceTag": "part3c",
                "plateTag": "vingilot",
                "ctaBadge": "ENTER 1K GIVEAWAY + FREE ART BOOK",
                "narration": (
                    "That is why Gandalf recoils in Bag End with genuine terror when Frodo holds out the Ring: "
                    "'Do not tempt me! Through me it would wield a power too great and terrible to imagine.' "
                    "Because Gandalf studied under Nienna, the Vala of pity and grief, he knew his own greatest virtue was the exact doorway the Ring would corrupt. "
                    "Tell us in the comments: would you rather survive under Sauron's open iron empire, or under Gandalf's righteous dictatorship? "
                    "Subscribe for Part IV of The Silmarillion Illustrated, and visit chroniclesofarda.com to read all 25 of Tolkien's Letters and enter our 1,000-Subscriber Merch Giveaway!"
                ),
            },
        ],
    },
    {
        "slug": "bridge5_tom_bombadil",
        "title": "Who Is Tom Bombadil Really? Every Clue Hidden in Tolkien's Letters",
        "outDir": str(EXPLAINERS_DIR),
        "lang": "en-gb",
        "format": "16x9",
        "enableMusic": True,
        "debateQuestion": "What is YOUR theory on Tom Bombadil: the Music of the Ainur incarnate, an unfallen Maia, or the spirit of Arda itself?",
        "tags": ["Tom Bombadil", "Lord of the Rings", "Tolkien Letters", "One Ring", "The Silmarillion", "Tolkien Lore"],
        "description": (
            "Gandalf is terrified to touch the One Ring. Galadriel trembles before it. Yet Tom Bombadil puts it on, laughs, and makes the Ring vanish. "
            "Discover every real clue Tolkien revealed in Letters #144 and #153.\n\n"
            "▶️ WATCH PART 1A (AINULINDALË & VALAQUENTA): https://youtu.be/tN6g2emuL1U"
        ),
        "segments": [
            {
                "chapterLabel": "THE UNTOUCHED ENIGMA",
                "headline": "The Only Being the One Ring Cannot Touch",
                "subline": "THE OLD FOREST · THIRD AGE 3018",
                "sourceTag": "part1a",
                "plateTag": "doriath",
                "narration": (
                    "Gandalf is terrified to touch the One Ring. Galadriel trembles when it is offered to her. "
                    "Even Sauron himself is bound to its fate. Yet in the middle of The Fellowship of the Ring, "
                    "a singing woodland figure in bright yellow boots casually slips Sauron's masterpiece onto his finger, laughs out loud, "
                    "doesn't turn invisible, makes the Ring itself vanish with a flick of his wrist, and hands it back to Frodo as if it were a shiny pebble. "
                    "Who on earth is Tom Bombadil?"
                ),
            },
            {
                "chapterLabel": "CLUE I · OLDER THAN MORGOTH",
                "headline": "Before the Dark Lord Came From Outside",
                "subline": "IARWAIN BEN-ADAR · OLDEST AND FATHERLESS",
                "sourceTag": "part1b",
                "plateTag": "timeless_halls",
                "narration": (
                    "Tom's own words drop a cosmological bombshell. 'Eldest, that's what I am,' he tells Frodo. "
                    "'Tom remembers the first raindrop and the first acorn. He knew the dark under the stars when it was fearless — "
                    "before the Dark Lord came from Outside.' Notice that capitalization: the Dark Lord from Outside is not Sauron — "
                    "it is Melkor, Morgoth himself, descending from the Timeless Halls into Arda at the dawn of creation! "
                    "The Elves call Tom Iarwain Ben-adar — Oldest and Fatherless."
                ),
            },
            {
                "chapterLabel": "CLUE II · LETTERS #144 & #153",
                "headline": "Tolkien Shattered the 'God' Fan Theory",
                "subline": "NOT ERU ILÚVATAR · AN INTENTIONAL MYSTERY",
                "sourceTag": "part2a",
                "plateTag": "valinor",
                "quoteText": "Even in a mythical Age there must be some enigmas, as there always are. Tom Bombadil is one — intentionally.",
                "quoteSource": "J.R.R. Tolkien · Letter #144 (1954)",
                "narration": (
                    "First, Tolkien explicitly shot down the most famous fan theory: in Letter 153 he confirmed that Tom Bombadil is NOT Eru Ilúvatar, God Himself. "
                    "Instead, Tolkien explained in Letter 144 and Letter 153 that Tom represents a pure, uncorrupted delight in knowing and naming living things "
                    "without any desire to dominate, possess, or control them. Because the One Ring operates entirely through the will to dominate, "
                    "Tom gives the Ring zero handle to grab. He is completely immune to its temptation — yet for that very reason, Gandalf warns at the Council of Elrond "
                    "that Tom would simply forget the Ring and lose it."
                ),
            },
            {
                "chapterLabel": "THE VERDICT",
                "headline": "The Living Echo of the Unmarred Music",
                "subline": "TEST YOUR LORE WITH DAILY ARDA-DLE",
                "sourceTag": "part3b",
                "plateTag": "valinor",
                "ctaBadge": "ENTER 1K GIVEAWAY + PLAY ARDA-DLE",
                "narration": (
                    "Whether you see Tom Bombadil as the living echo of the Ainulindalë's first theme, an independent spirit of the unmarred earth, "
                    "or Tolkien's deliberate reminder that no encyclopedia can ever cage every wonder in creation, Tom proves the core truth of Middle-earth: "
                    "true mastery is never about owning the world. Drop your favorite Bombadil theory in the comments, subscribe for Part IV of The Silmarillion Illustrated, "
                    "and play our free Daily Arda-dle game at chroniclesofarda.com!"
                ),
            },
        ],
    },
    {
        "slug": "bridge6_new_shadow_sequel",
        "title": "The Dark Sequel to Lord of the Rings Tolkien Was Too Afraid to Finish (The New Shadow)",
        "outDir": str(EXPLAINERS_DIR),
        "lang": "en-gb",
        "format": "16x9",
        "enableMusic": True,
        "debateQuestion": "Are you glad Tolkien abandoned The New Shadow, or do you wish he had finished the dark Fourth Age sequel?",
        "tags": ["The New Shadow", "Lord of the Rings Sequel", "Fourth Age", "Tolkien Lore", "Gondor", "Aragorn", "Letter 256"],
        "description": (
            "105 years after Sauron's fall, J.R.R. Tolkien began writing a direct sequel to The Lord of the Rings called The New Shadow — "
            "filled with Gondor youth cults and a conspiracy called the Dark Tree. After 13 pages, he stopped forever. Here is why.\n\n"
            "▶️ WATCH PART 3C (RETURN OF THE NOLDOR): https://youtu.be/ofrKNpKxs6M"
        ),
        "segments": [
            {
                "chapterLabel": "THE ABANDONED SEQUEL",
                "headline": "105 Years After the Fall of Sauron",
                "subline": "FOURTH AGE GONDOR · KING ELDARION'S REIGN",
                "sourceTag": "part3c",
                "plateTag": "numenor",
                "narration": (
                    "Most fans believe J.R.R. Tolkien ended Middle-earth cleanly when Frodo sailed away from the Grey Havens. "
                    "Almost nobody realizes that Tolkien actually began writing a direct sequel to The Lord of the Rings called The New Shadow — "
                    "set roughly 105 years after the downfall of Sauron, during the reign of Aragorn and Arwen's son, King Eldarion. "
                    "Yet after just thirteen chilling pages, Tolkien put down his pen and abandoned it forever. "
                    "What he wrote inside those thirteen pages reveals the darkest truth about human nature in his entire universe."
                ),
            },
            {
                "chapterLabel": "ACT I · BOREDOM IN PARADISE",
                "headline": "The Cult of the Dark Tree in Minas Tirith",
                "subline": "BORLAS, YOUNG SAELON & HERUMOR THE BLACK LORD",
                "sourceTag": "part3b",
                "plateTag": "gondolin",
                "narration": (
                    "The story opens in a peaceful garden in Gondor, where an elderly nobleman named Borlas — the younger son of Beregond, "
                    "Pippin's old friend from The Return of the King — debates with a sharp, cynical youth named Saelon. "
                    "In a golden age without Orcs, without Nazgûl, and without Sauron, young men in Gondor have grown restless and bored with goodness. "
                    "Boys play games pretending to be Orcs, vandalize orchards for sport, and whisper darkly about an underground cult called the Dark Tree — "
                    "led by a shadowy figure named Herumor, meaning 'Black Lord' in Quenya."
                ),
            },
            {
                "chapterLabel": "ACT II · WHY TOLKIEN WALKED AWAY",
                "headline": "Letter #256 — 'Sinister and Depressing'",
                "subline": "THE SHADOW WAS NO LONGER SAURON — IT WAS US",
                "sourceTag": "part3a",
                "plateTag": "angband",
                "quoteText": "I did begin a story placed about 100 years after the Downfall, but it proved both sinister and depressing... Man's quick satiety with good.",
                "quoteSource": "J.R.R. Tolkien · Letter #256 (1964)",
                "narration": (
                    "In Letter 256, Tolkien confessed why he could not bear to finish The New Shadow. "
                    "With the Elves gone into the West and Sauron's external shadow broken, any new evil in the Fourth Age could no longer come from a fallen angel in Mordor. "
                    "It could only come from the quiet rot inside human hearts — conspiracy, cynicism, and what Tolkien called a 'quick satiety with good.' "
                    "Instead of high mythic heroism, the story was turning into a grim political thriller. As Tolkien wrote: 'It would have been a thriller — and not worth doing.'"
                ),
            },
            {
                "chapterLabel": "EPILOGUE · EXPLORE ALL 26 TOLKIEN BOOKS",
                "headline": "The Complete Canon at Chronicles of Arda",
                "subline": "CHRONICLESOFARDA.COM/CANON",
                "sourceTag": "part1a",
                "plateTag": "vingilot",
                "ctaBadge": "SUBSCRIBE + FREE 17-PAGE ART BOOK",
                "narration": (
                    "Today, the surviving draft of The New Shadow sits inside Volume 12 of The History of Middle-earth — "
                    "a haunting reminder that even after the Ring is unmade, every generation still faces its own shadow. "
                    "Tell us in the comments: are you glad Tolkien left the Fourth Age in peace, or would you have read The New Shadow? "
                    "Subscribe now for Part IV of The Silmarillion Illustrated and grab our free 17-page Art Book at chroniclesofarda.com!"
                ),
            },
        ],
    },
    {
        "slug": "doc1_galadriel_complete_history",
        "title": "The Complete Untold History of Galadriel: From Valinor to the Third Age (Lore Documentary)",
        "outDir": str(EXPLAINERS_DIR),
        "lang": "en-gb",
        "format": "16x9",
        "enableMusic": True,
        "debateQuestion": "Was Galadriel's greatest triumph refusing Fëanor in Valinor, or refusing Frodo's Ring 8,000 years later?",
        "tags": ["Galadriel", "Galadriel Explained", "Lord of the Rings", "The Silmarillion", "Tolkien Documentary", "Feanor", "Valinor", "Lothlorien"],
        "description": (
            "Before the Sun or Moon existed, Galadriel walked beneath the Two Trees of Valinor, defied Fëanor three times, crossed the Grinding Ice of Helcaraxë, "
            "studied under Melian the Maia in Doriath, saw through Sauron's disguise as Annatar, and endured an 8,300-year exile before passing the final test of the One Ring.\n\n"
            "▶️ WATCH THE SILMARILLION ILLUSTRATED PART 3A (FLIGHT OF THE NOLDOR): https://youtu.be/J90DeyDUs5Q"
        ),
        "segments": [
            {
                "chapterLabel": "PROLOGUE · THE LAST CHILD OF THE TREES",
                "headline": "Older Than the Sun and the Moon",
                "subline": "BEFORE THE FIRST SUNRISE · YEARS OF THE TREES 1362",
                "sourceTag": "part2a",
                "plateTag": "valinor",
                "narration": (
                    "When Frodo Baggins kneels beneath the golden mallorn trees of Lothlórien, he is not merely standing before an Elven queen. "
                    "He is standing before the last surviving rebel prince of Valinor — a witness older than the Sun, older than the Moon, "
                    "and older than every human kingdom that has ever risen or fallen in Middle-earth. "
                    "To understand why Galadriel's test with the One Ring is the quiet climax of eight thousand years of pride and exile, "
                    "we have to travel back before time itself had days."
                ),
            },
            {
                "chapterLabel": "CHAPTER I · THE LIGHT IN HER HAIR",
                "headline": "Why Fëanor Begged Her Three Times",
                "subline": "TIRION UPON TÚNA · THE SILMARIL ORIGIN",
                "sourceTag": "part2b",
                "plateTag": "silmarils",
                "quoteText": "Her hair was held a marvel unmatched — golden like the gold of Laurelin, touched with the silver of Telperion.",
                "quoteSource": "Unfinished Tales · History of Galadriel & Celeborn",
                "narration": (
                    "Born in Tirion to Finarfin and Eärwen, Galadriel was the niece of Fëanor — the greatest craftsman the Elves ever produced. "
                    "Legend held that her hair captured the blended radiance of both Laurelin and Telperion, the sacred Two Trees of Valinor. "
                    "Three times Fëanor begged her for a single strand of hair as inspiration for his greatest work. "
                    "Three times Galadriel looked straight into his burning mind, saw the darkness of possessiveness beneath his brilliance, and refused him coldly. "
                    "Seven millennia later, when a dusty dwarf named Gimli asked gently for just one hair as a pledge of friendship between Elf and Dwarf, "
                    "Galadriel gave him three — silently healing the oldest wound in Tolkien's entire mythology."
                ),
            },
            {
                "chapterLabel": "CHAPTER II · THE ICE OF HELCARAXË",
                "headline": "Pride, Rebellion & the Doom of Mandos",
                "subline": "THE FLIGHT OF THE NOLDOR · YEARS OF THE TREES 1495",
                "sourceTag": "part3a",
                "plateTag": "helcaraxe",
                "narration": (
                    "Galadriel never swore Fëanor's bloodthirsty Oath, and she fought fiercely on the side of her mother's Teleri kin during the Kinslaying at Alqualondë. "
                    "Yet she did not turn back when the Valar pronounced the Doom of Mandos. Why? "
                    "Because deep in her heart burned a fierce, royal ambition: she longed to see the wide, unguarded lands of Middle-earth "
                    "and to rule a realm entirely of her own will. Abandoned when Fëanor burned the swan-ships at Losgar, "
                    "Galadriel marched with Fingolfin across the screaming, grinding sea-ice of the Helcaraxë — enduring decades of starless cold to reach Beleriand."
                ),
            },
            {
                "chapterLabel": "CHAPTER III · APPRENTICE OF AN ANGEL",
                "headline": "Doriath & the Wisdom of Melian the Maia",
                "subline": "THE FIRST AGE · THOUSAND CAVES OF MENEGROTH",
                "sourceTag": "part3b",
                "plateTag": "doriath",
                "narration": (
                    "While her brothers Finrod, Angrod, and Aegnor built fortresses and marched into the meat-grinder of Morgoth's wars, "
                    "Galadriel chose a subtler path. In the enchanted forest kingdom of Doriath she wed Celeborn and became the student and confidante of Melian the Maia — "
                    "an angelic spirit of the same cosmic order as Gandalf and Sauron. From Melian, Galadriel learned how to weave protective enchantment around an entire land, "
                    "how to read unspoken malice across leagues of shadow, and how to preserve grace inside a dying world. "
                    "Everything Lothlórien later became was born in the hidden caverns of Menegroth."
                ),
            },
            {
                "chapterLabel": "CHAPTER IV · THE LONG WAR AGAINST SAURON",
                "headline": "The Only Mind Sauron Could Never Deceive",
                "subline": "SECOND AGE · EREGION & THE RING NENYA",
                "sourceTag": "part2b",
                "plateTag": "tirion",
                "quoteText": "In the end she perceived his mind, and looked upon him with mercy and understanding no longer, but with unyielding defiance.",
                "quoteSource": "J.R.R. Tolkien · Unfinished Tales",
                "narration": (
                    "When Morgoth was finally cast into the Void at the end of the First Age, the Valar offered pardon to the exiled Noldor. "
                    "Proudly, Galadriel refused to kneel and remained in Middle-earth. Centuries later, when a radiant stranger calling himself Annatar, the Lord of Gifts, "
                    "arrived in Eregion teaching Celebrimbor how to forge Rings of Power, Galadriel alone saw through the mask. "
                    "She distrusted Annatar from the first hour, knowing him to be a surviving servant of Angband. "
                    "When Sauron forged the One Ring in Mount Doom, Celebrimbor entrusted Nenya — the Adamant Ring of Water — to Galadriel. "
                    "For three thousand years she guarded Lothlórien, turning it into a timeless echo of Valinor itself."
                ),
            },
            {
                "chapterLabel": "CHAPTER V · THE FINAL TEST",
                "headline": "I Pass the Test — I Will Diminish",
                "subline": "THIRD AGE 3019 · THE MIRROR OF GALADRIEL",
                "sourceTag": "part3c",
                "plateTag": "vingilot",
                "ctaBadge": "ENTER 1K GIVEAWAY + FREE ART BOOK",
                "narration": (
                    "Now return to that quiet glade beside the Mirror of Galadriel. When Frodo freely offers her the One Ring, "
                    "every desire that drove her out of Valinor eight thousand years earlier flares up at once: the power to overthrow Sauron, "
                    "to rule Middle-earth as a radiant, terrible Queen whom all would love and despair. "
                    "In a single heartbeat, she lets go of eight millennia of pride. 'I pass the test,' she whispers. "
                    "'I will diminish, and go into the West, and remain Galadriel.' That single refusal lifted the ancient Ban of the Valar and earned her passage home across the Straight Road. "
                    "Subscribe for Part IV of The Silmarillion Illustrated, and explore our interactive Atlas of Arda and free 17-page Art Book at chroniclesofarda.com!"
                ),
            },
        ],
    },
]


GLOBAL_SHORTS_TOPICS = [
    {
        "key": "short01_gandalf_ring",
        "sourceTag": "part1b",
        "plateTag": "iron_crown",
        "langs": {
            "en-gb": {
                "title": "Why Gandalf With the One Ring Would Be WORSE Than Sauron #Shorts #LordOfTheRings",
                "chapterLabel": "TOLKIEN LETTER #246",
                "headline": "WORSE THAN SAURON",
                "subline": "What If Gandalf Took the Ring?",
                "ctaBadge": "FREE ART BOOK · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "Most Lord of the Rings fans think Gandalf with the One Ring would just become another Sauron. "
                    "In Letter 246, Tolkien revealed something far darker: Gandalf would have been FAR worse! "
                    "Under Sauron, people know evil is evil, so hope survives. "
                    "Under Ring-Lord Gandalf, he would rule with 'righteous' tyranny — forcing peace, erasing free will, "
                    "and making goodness itself detestable. That's why Gandalf trembled when Frodo offered it! "
                    "Subscribe for more First Age lore and claim your free Art Book at chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Gandalf", "Lord of the Rings", "One Ring", "Tolkien Lore"],
            },
            "es-mx": {
                "title": "Por qué Gandalf con el Anillo Único sería PEOR que Sauron #Shorts #ElSeñorDeLosAnillos",
                "chapterLabel": "CARTA #246 DE TOLKIEN",
                "headline": "PEOR QUE SAURON",
                "subline": "¿Si Gandalf tomara el Anillo?",
                "ctaBadge": "LIBRO DE ARTE GRATIS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "La mayoría de los fans cree que Gandalf con el Anillo Único sería simplemente otro Sauron. "
                    "Pero en la Carta 246, Tolkien reveló algo mucho más aterrador: ¡Gandalf habría sido mucho peor! "
                    "Bajo Sauron, el mal es evidente y la esperanza sobrevive. "
                    "Pero Gandalf impondría una tiranía 'justa', eliminando el libre albedrío por compasión hasta volver odioso al propio bien. "
                    "¡Por eso tembló cuando Frodo se lo ofreció! Suscríbete y entra a chroniclesofarda.com para el libro de arte gratis."
                ),
                "tags": ["Shorts", "El Señor de los Anillos", "Gandalf", "Tolkien", "El Silmarillion"],
            },
            "pt-br": {
                "title": "Por que Gandalf com o Um Anel seria PIOR que Sauron #Shorts #OSenhorDosAneis",
                "chapterLabel": "CARTA #246 DE TOLKIEN",
                "headline": "PIOR QUE SAURON",
                "subline": "E se Gandalf pegasse o Anel?",
                "ctaBadge": "LIVRO DE ARTE GRÁTIS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "A maioria dos fãs acha que Gandalf com o Um Anel seria apenas outro Sauron. "
                    "Mas na Carta 246, Tolkien revelou algo muito mais sombrio: Gandalf teria sido muito pior! "
                    "Sob Sauron, o mal é óbvio e a esperança resiste. "
                    "Já Gandalf governaria com uma tirania 'justa', destruindo o livre-arbítrio em nome da piedade até tornar o próprio bem odioso. "
                    "Por isso ele tremeu diante de Frodo! Inscreva-se e baixe o livro de arte grátis em chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "O Senhor dos Anéis", "Gandalf", "Tolkien", "O Silmarillion"],
            },
        },
    },
    {
        "key": "short02_galadriel_3_hairs",
        "sourceTag": "part2b",
        "plateTag": "silmarils",
        "langs": {
            "en-gb": {
                "title": "Why Galadriel Gave Gimli 3 Hairs (And Refused Fëanor for 8,000 Years) #Shorts #Tolkien",
                "chapterLabel": "HIDDEN LOTR DETAIL",
                "headline": "3 GOLDEN HAIRS",
                "subline": "The 8,000-Year Insult to Fëanor",
                "ctaBadge": "ENTER 1K GIVEAWAY · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "You thought Galadriel giving Gimli three strands of her hair was just a sweet gesture? "
                    "Wait until you hear the eight-thousand-year backstory! "
                    "Before the Sun existed, Fëanor — the greatest Elf who ever lived — begged Galadriel three times for a single hair to inspire the Silmarils. "
                    "She saw his dark pride and refused him all three times. "
                    "Eight millennia later, Gimli asked humbly for just one hair — and Galadriel gave him three, healing the oldest grudge in Middle-earth! "
                    "Subscribe for Part IV and learn real Elvish free at chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Galadriel", "Gimli", "Feanor", "Lord of the Rings", "The Silmarillion"],
            },
            "es-mx": {
                "title": "Por qué Galadriel dio 3 cabellos a Gimli y se los negó a Fëanor #Shorts #Tolkien",
                "chapterLabel": "SECRETO DEL SILMARILLION",
                "headline": "3 CABELLOS DE ORO",
                "subline": "El secreto de 8,000 años",
                "ctaBadge": "SORTEO Y LIBRO GRATIS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "¿Pensaste que Galadriel dándole tres cabellos a Gimli era solo un gesto amable? "
                    "¡Espera a conocer la historia de hace ocho mil años! "
                    "Antes de que existiera el Sol, Fëanor — el elfo más poderoso — le rogó tres veces a Galadriel un solo cabello para inspirar los Silmarils. "
                    "Ella vio su orgullo oscuro y lo rechazó las tres veces. "
                    "Ocho milenios después, Gimli pidió humildemente solo uno... y ella le dio tres, sanando la herida más antigua de la Tierra Media. "
                    "¡Suscríbete y aprende élfico gratis en chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Galadriel", "Gimli", "El Señor de los Anillos", "El Silmarillion"],
            },
            "pt-br": {
                "title": "Por que Galadriel deu 3 fios de cabelo a Gimli e negou a Fëanor #Shorts #Tolkien",
                "chapterLabel": "SEGREDO DO SILMARILLION",
                "headline": "3 FIOS DE OURO",
                "subline": "A história de 8.000 anos",
                "ctaBadge": "SORTEIO E LIVRO GRÁTIS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "Você achou que Galadriel dar três fios de cabelo para Gimli foi apenas gentileza? "
                    "Espere ouvir o segredo de oito mil anos! "
                    "Antes do Sol existir, Fëanor — o maior elfo da história — implorou três vezes por um único fio de cabelo dela para inspirar as Silmarils. "
                    "Ela viu seu orgulho sombrio e recusou todas as vezes. "
                    "Oito milênios depois, Gimli pediu humildemente apenas um fio — e ela deu três, curando a ferida mais antiga da Terra-média! "
                    "Inscreva-se e aprenda élfico grátis em chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Galadriel", "Gimli", "O Senhor dos Anéis", "O Silmarillion"],
            },
        },
    },
    {
        "key": "short03_balrog_fallen_angel",
        "sourceTag": "part3c",
        "plateTag": "angband",
        "langs": {
            "en-gb": {
                "title": "The Balrog in Moria Wasn't a Monster — It Was Gandalf's Fallen Brother #Shorts #LOTR",
                "chapterLabel": "FIRST AGE TRUTH",
                "headline": "FALLEN ANGEL",
                "subline": "What the Balrog Really Was",
                "ctaBadge": "FREE ART BOOK · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "The Balrog Gandalf fought in Moria wasn't some mindless cave demon! "
                    "In The Silmarillion, Balrogs were Valaraukar — immortal angelic Maiar of fire, created alongside Gandalf and Sauron before time began. "
                    "Corrupted by Morgoth, they wielded whips of flame and once slew Fëanor himself. "
                    "So on the Bridge of Khazad-dûm, you weren't watching a wizard fight a beast — "
                    "you were watching two primordial angels settle a war older than the stars! "
                    "Subscribe and enter our 1K Merch Giveaway at chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Balrog", "Gandalf", "Lord of the Rings", "The Silmarillion"],
            },
            "es-mx": {
                "title": "El Balrog de Moria NO era un monstruo — era un ángel caído como Gandalf #Shorts #LOTR",
                "chapterLabel": "VERDAD DE LA PRIMERA EDAD",
                "headline": "ÁNGEL CAÍDO",
                "subline": "Qué era realmente el Balrog",
                "ctaBadge": "LIBRO GRATIS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "¡El Balrog que enfrentó Gandalf en Moria no era un monstruo cualquiera! "
                    "En El Silmarillion, los Balrogs eran Valaraukar: espíritus angélicos Maiar de fuego, del mismo orden divino que Gandalf y Sauron. "
                    "Corrompidos por Morgoth antes del amanecer del mundo, llegaron a matar al mismísimo Fëanor. "
                    "En el puente de Khazad-dûm no viste a un mago contra una bestia, sino a dos ángeles eternos librando una guerra más antigua que las estrellas. "
                    "¡Suscríbete y visita chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Balrog", "Gandalf", "El Señor de los Anillos", "El Silmarillion"],
            },
            "pt-br": {
                "title": "O Balrog de Moria NÃO era um monstro — era um anjo caído como Gandalf #Shorts #LOTR",
                "chapterLabel": "VERDADE DA PRIMEIRA ERA",
                "headline": "ANJO CAÍDO",
                "subline": "O que o Balrog realmente era",
                "ctaBadge": "LIVRO GRÁTIS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "O Balrog que Gandalf enfrentou em Moria não era um simples monstro das cavernas! "
                    "Em O Silmarillion, os Balrogs eram Valaraukar — espíritos angelicais Maiar de fogo, da mesma ordem cósmica de Gandalf e Sauron. "
                    "Corrompidos por Morgoth antes do início dos tempos, eles chegaram a derrubar o próprio Fëanor. "
                    "Na ponte de Khazad-dûm, você viu dois anjos primordiais decidindo uma guerra mais antiga que as estrelas! "
                    "Inscreva-se e acesse chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Balrog", "Gandalf", "O Senhor dos Anéis", "O Silmarillion"],
            },
        },
    },
    {
        "key": "short04_tom_bombadil_ring",
        "sourceTag": "part1a",
        "plateTag": "doriath",
        "langs": {
            "en-gb": {
                "title": "Why the One Ring Had ZERO Power Over Tom Bombadil #Shorts #LordOfTheRings",
                "chapterLabel": "TOLKIEN ENIGMA",
                "headline": "IMMUNE TO THE RING",
                "subline": "Tom Bombadil's True Secret",
                "ctaBadge": "PLAY DAILY ARDA-DLE · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "Gandalf won't even touch the One Ring. Galadriel trembles before it. "
                    "Yet Tom Bombadil slips Sauron's Ring onto his finger, laughs out loud, doesn't turn invisible, and hands it back like a pebble! "
                    "Why? Because the One Ring only works on the desire to dominate and control. "
                    "In Letters 144 and 153, Tolkien confirmed Tom is NOT God — he is pure delight in living things with zero wish to own anything. "
                    "So the Ring has nothing to grab! Drop your Tom Bombadil theory below and play Daily Arda-dle at chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Tom Bombadil", "One Ring", "Lord of the Rings", "Tolkien"],
            },
            "es-mx": {
                "title": "Por qué el Anillo Único NO tuvo ningún poder sobre Tom Bombadil #Shorts #Tolkien",
                "chapterLabel": "ENIGMA DE TOLKIEN",
                "headline": "INMUNE AL ANILLO",
                "subline": "El secreto de Tom Bombadil",
                "ctaBadge": "JUEGA ARDA-DLE · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "Gandalf teme tocar el Anillo Único. Galadriel tiembla ante él. "
                    "Pero Tom Bombadil se lo pone en el dedo, se ríe, no se vuelve invisible y lo devuelve como si fuera una piedra brillante. "
                    "¿Por qué? Porque el Anillo solo funciona con el deseo de dominar. "
                    "En sus cartas, Tolkien aclaró que Tom no es Dios, sino alegría pura sin ningún deseo de poseer nada. ¡El Anillo no tiene de dónde sujetarlo! "
                    "Déjanos tu teoría en comentarios y visita chroniclesofarda.com."
                ),
                "tags": ["Shorts", "Tom Bombadil", "Anillo Único", "El Señor de los Anillos", "Tolkien"],
            },
            "pt-br": {
                "title": "Por que o Um Anel NÃO teve poder algum sobre Tom Bombadil #Shorts #Tolkien",
                "chapterLabel": "ENIGMA DE TOLKIEN",
                "headline": "IMUNE AO ANEL",
                "subline": "O segredo de Tom Bombadil",
                "ctaBadge": "JOGUE ARDA-DLE · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "Gandalf tem medo de tocar no Um Anel. Galadriel treme diante dele. "
                    "Mas Tom Bombadil coloca o Anel no dedo, dá risada, não fica invisível e devolve como se fosse uma pedrinha! "
                    "Por quê? Porque o Um Anel só domina quem deseja controlar. "
                    "Nas suas cartas, Tolkien confirmou que Tom não é Deus — ele ama a vida sem querer possuir nada, então o Anel não tem onde se agarrar! "
                    "Comente sua teoria e jogue Arda-dle em chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "Tom Bombadil", "Um Anel", "O Senhor dos Anéis", "Tolkien"],
            },
        },
    },
    {
        "key": "short05_new_shadow_sequel",
        "sourceTag": "part3a",
        "plateTag": "numenor",
        "langs": {
            "en-gb": {
                "title": "The Dark Sequel to Lord of the Rings Tolkien Was Too Scared to Finish #Shorts #LOTR",
                "chapterLabel": "ABANDONED SEQUEL",
                "headline": "TOO DARK TO FINISH",
                "subline": "Tolkien's Lost 4th Age Book",
                "ctaBadge": "ALL 26 BOOKS · CHRONICLESOFARDA.COM/CANON ▼",
                "narration": (
                    "Did you know J.R.R. Tolkien started writing a direct sequel to The Lord of the Rings — and quit after thirteen pages? "
                    "Called The New Shadow, it took place 105 years after Aragorn's reign in peaceful Gondor, "
                    "where bored young men formed a secret cult called the Dark Tree worshipping a mysterious 'Black Lord.' "
                    "Tolkien abandoned it in Letter 256, calling it 'sinister and depressing,' because without Sauron, the new evil came from inside human hearts. "
                    "Would you have read it? Subscribe and explore all 26 Tolkien books at chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "The New Shadow", "Lord of the Rings Sequel", "Tolkien", "Gondor"],
            },
            "es-mx": {
                "title": "La oscura secuela de El Señor de los Anillos que Tolkien abandonó #Shorts #Tolkien",
                "chapterLabel": "SECUELA ABANDONADA",
                "headline": "DEMASIADO OSCURA",
                "subline": "La Nueva Sombra (4ª Edad)",
                "ctaBadge": "TODOS LOS LIBROS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "¿Sabías que Tolkien empezó una secuela directa de El Señor de los Anillos y la abandonó tras trece páginas? "
                    "Llamada La Nueva Sombra, ocurría cien años después de Aragorn en una Gondor en paz, "
                    "donde jóvenes aburridos creaban un culto secreto llamado el Árbol Oscuro. "
                    "Tolkien la dejó porque le pareció siniestra y deprimente: sin Sauron, el nuevo mal nacía del corazón humano. "
                    "¿La habrías leído? ¡Suscríbete y explora los 26 libros de Tolkien en chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "La Nueva Sombra", "El Señor de los Anillos", "Tolkien", "Gondor"],
            },
            "pt-br": {
                "title": "A continuação sombria de O Senhor dos Anéis que Tolkien abandonou #Shorts #Tolkien",
                "chapterLabel": "SEQUÊNCIA ABANDONADA",
                "headline": "SOMBRIA DEMAIS",
                "subline": "A Nova Sombra (4ª Era)",
                "ctaBadge": "TODOS OS LIVROS · CHRONICLESOFARDA.COM ▼",
                "narration": (
                    "Você sabia que Tolkien começou uma continuação direta de O Senhor dos Anéis e desistiu após treze páginas? "
                    "Chamada A Nova Sombra, se passava cem anos após Aragorn em uma Gondor pacífica, "
                    "onde jovens entediados criavam um culto secreto chamado a Árvore Sombria. "
                    "Tolkien abandonou a história por achá-la sinistra e deprimente: sem Sauron, o novo mal vinha do coração humano. "
                    "Você teria lido? Inscreva-se e veja todos os 26 livros em chroniclesofarda.com!"
                ),
                "tags": ["Shorts", "A Nova Sombra", "O Senhor dos Anéis", "Tolkien", "Gondor"],
            },
        },
    },
]


def build_long_forms():
    results = []
    for spec in LONG_FORM_SPECS:
        out_mp4 = EXPLAINERS_DIR / f"{spec['slug']}.mp4"
        if out_mp4.exists() and out_mp4.stat().st_size > 1_000_000:
            print(f"[SKIP] Already built: {out_mp4.name}", flush=True)
            continue
        print(f"[BUILD 16:9] {spec['slug']}...", flush=True)
        res = build_explainer(spec)
        print(f"  -> OK: {res['slug']}.mp4 ({res['durationSec']}s)", flush=True)
        results.append(res)
    return results


def build_global_shorts():
    manifest = []
    for topic in GLOBAL_SHORTS_TOPICS:
        for lang_code, cfg in topic["langs"].items():
            lang_short = lang_code.split("-")[0]
            out_dir = GLOBAL_SHORTS_DIR / lang_short
            out_dir.mkdir(parents=True, exist_ok=True)
            slug = f"{lang_short}_{topic['key']}"
            out_mp4 = out_dir / f"{slug}.mp4"
            if not (out_mp4.exists() and out_mp4.stat().st_size > 500_000):
                spec = {
                    "slug": slug,
                    "title": cfg["title"],
                    "outDir": str(out_dir),
                    "lang": lang_code,
                    "format": "9x16",
                    "speed": 1.06 if lang_code == "en-gb" else 1.05,
                    "enableMusic": True,
                    "tags": cfg["tags"],
                    "description": cfg["title"],
                    "segments": [
                        {
                            "chapterLabel": cfg["chapterLabel"],
                            "headline": cfg["headline"],
                            "subline": cfg["subline"],
                            "narration": cfg["narration"],
                            "sourceTag": topic["sourceTag"],
                            "plateTag": topic["plateTag"],
                            "ctaBadge": cfg["ctaBadge"],
                        }
                    ],
                }
                print(f"[BUILD 9:16 {lang_short.upper()}] {slug}...", flush=True)
                res = build_explainer(spec)
                print(f"  -> OK: {slug}.mp4 ({res['durationSec']}s)", flush=True)
            else:
                print(f"[SKIP] Already built: {slug}.mp4", flush=True)
            manifest.append(
                {
                    "slug": slug,
                    "lang": lang_code,
                    "title": cfg["title"],
                    "mp4Path": str(out_mp4),
                    "srtPath": str(out_dir / f"{slug}.srt"),
                    "tags": cfg["tags"],
                }
            )
    (GLOBAL_SHORTS_DIR / "GLOBAL_SHORTS_POSTING_MANIFEST.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Global Shorts Kit manifest saved ({len(manifest)} multi-language Shorts)!", flush=True)


def main():
    only = set(sys.argv[1:])
    if not only or "thumbs" in only:
        build_all_thumbnails()
    if not only or "long" in only:
        build_long_forms()
    if not only or "shorts" in only:
        build_global_shorts()


if __name__ == "__main__":
    main()
