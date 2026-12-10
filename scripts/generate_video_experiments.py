#!/usr/bin/env python3
"""
Chronicles of Arda — Multi-Style Video Experiment Factory (Zero GPU!)
Generates 4 distinct high-CTR YouTube video styles from existing rendered B-roll
+ local Kokoro-82M British narration + crisp editorial PIL/FFmpeg title/stat cards:
  - Style A: Deep-Dive Lore Essay ("Before Sauron: How Morgoth Actually Broke Middle-earth")
  - Style B: Versus / Debate Video ("Fëanor vs. Fingolfin — Greatest Elf in Tolkien Lore?")
  - Style C: Top 5 Listicle ("5 Terrifying Things in Tolkien's Lore Older Than Sauron")
  - Style D: Interactive 60s Lore Quiz Short (vertical 9:16 with countdown bar & score CTA)
"""
import glob
import os
import subprocess
import sys
import textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/Users/te451223/Downloads/movie time")
FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
FFPROBE = str(ROOT / "node_modules/ffprobe-static/bin/darwin/arm64/ffprobe")
if not os.path.exists(FFPROBE):
    FFPROBE = "ffprobe"
KOKORO_PY = str(ROOT / "local_engines/kokoro-venv/bin/python3")
KOKORO_SCRIPT = str(ROOT / "local_engines/kokoro_tts.py")
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
OUT = REL / "style_experiments"
OUT.mkdir(parents=True, exist_ok=True)

FONT_BOLD = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"
FONT_SERIF = "/System/Library/Fonts/Supplemental/Georgia.ttf"


def fnt(sz: int, bold: bool = False):
    p = FONT_BOLD if bold else FONT_SERIF
    return ImageFont.truetype(p, sz) if os.path.exists(p) else ImageFont.load_default()


def probe_dur(path: str) -> float:
    out = subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ], text=True).strip()
    return float(out)


def tts_kokoro(text: str, out_wav: str, voice: str = "bm_george", speed: float = 1.03):
    if os.path.exists(out_wav) and os.path.getsize(out_wav) > 2000:
        return
    subprocess.run([KOKORO_PY, KOKORO_SCRIPT, "--text", text, "--voice", voice, "--speed", str(speed), "--out", out_wav], check=True)


def find_ep_mp4(folder: str) -> str:
    d = REL / folder
    mp4s = [str(p) for p in d.glob("*.mp4") if "intro" not in p.name.lower()]
    assert mp4s, f"No mp4 in {d}"
    return mp4s[0]


def make_overlay_card(w: int, h: int, eyebrow: str, title: str, badge: str, out_png: str):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Cinematic bottom-left editorial banner bar (transparent over B-roll)
    if w > h:
        d.rectangle([0, h - 190, w, h], fill=(11, 12, 16, 205))
        d.line([(60, h - 190), (w - 60, h - 190)], fill=(200, 162, 83, 255), width=3)
        if badge:
            d.rectangle([60, 48, 60 + 26 * len(badge) + 36, 108], fill=(200, 162, 83, 240))
            d.text((78, 60), badge, fill=(11, 12, 16, 255), font=fnt(30, True))
        d.text((64, h - 165), eyebrow.upper(), fill=(232, 201, 122, 255), font=fnt(24, True))
        d.text((64, h - 122), title, fill=(244, 239, 230, 255), font=fnt(48, True))
    else:
        # 9:16 Vertical card (Quiz / Short)
        d.rectangle([0, 0, w, 420], fill=(11, 12, 16, 230))
        d.line([(80, 420), (w - 80, 420)], fill=(200, 162, 83, 255), width=4)
        d.rectangle([0, h - 300, w, h], fill=(11, 12, 16, 220))
        if badge:
            b = d.textbbox((0, 0), badge, font=fnt(34, True))
            tw = b[2] - b[0]
            d.rectangle([(w - tw) // 2 - 24, 70, (w + tw) // 2 + 24, 128], fill=(200, 162, 83, 255))
            d.text(((w - tw) // 2, 80), badge, fill=(11, 12, 16, 255), font=fnt(34, True))
        ey = textwrap.wrap(eyebrow, width=28)
        y = 165
        for line in ey:
            b = d.textbbox((0, 0), line, font=fnt(46, True))
            d.text(((w - (b[2] - b[0])) // 2, y), line, fill=(244, 239, 230, 255), font=fnt(46, True))
            y += 58
        if title:
            tl = textwrap.wrap(title, width=26)
            y2 = h - 240
            for line in tl:
                b = d.textbbox((0, 0), line, font=fnt(44, True))
                d.text(((w - (b[2] - b[0])) // 2, y2), line, fill=(232, 201, 122, 255), font=fnt(44, True))
                y2 += 54
    im.save(out_png, "PNG")


def make_thumbnail(bg_img: str, badge: str, line1: str, line2: str, out_jpg: str):
    im = Image.open(bg_img).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
    ov = Image.new("RGBA", (1280, 720), (8, 10, 16, 105))
    im = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(im)
    d.rectangle([48, 44, 48 + 22 * len(badge) + 40, 106], fill=(200, 162, 83))
    d.text((68, 56), badge, fill=(11, 12, 16), font=fnt(32, True))
    d.text((52, 470), line1, fill=(244, 239, 230), font=fnt(68, True))
    d.text((54, 562), line2, fill=(232, 201, 122), font=fnt(42, True))
    im.save(out_jpg, "JPEG", quality=92)


def assemble_segments(segments: list[dict], out_mp4: str, vertical: bool = False):
    w, h = (1080, 1920) if vertical else (1920, 1080)
    tmp_dir = OUT / "_tmp"
    tmp_dir.mkdir(exist_ok=True)
    part_files = []

    for idx, seg in enumerate(segments):
        wav = str(tmp_dir / f"{Path(out_mp4).stem}_seg{idx:02d}.wav")
        ov = str(tmp_dir / f"{Path(out_mp4).stem}_seg{idx:02d}.png")
        seg_mp4 = str(tmp_dir / f"{Path(out_mp4).stem}_seg{idx:02d}.mp4")

        tts_kokoro(seg["narration"], wav, voice=seg.get("voice", "bm_george"), speed=seg.get("speed", 1.04))
        dur = probe_dur(wav) + 0.55
        make_overlay_card(w, h, seg["eyebrow"], seg["title"], seg.get("badge", ""), ov)

        vf = (
            f"[0:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps=24[bg];"
            f"[bg][2:v]overlay=0:0,fade=t=in:st=0:d=0.35,fade=t=out:st={max(0.2, dur - 0.35):.2f}:d=0.35[v]"
        )
        cmd = [
            FFMPEG, "-y",
            "-ss", str(seg["src_start"]), "-t", f"{dur:.2f}", "-i", seg["src_mp4"],
            "-i", wav,
            "-i", ov,
            "-filter_complex", vf,
            "-map", "[v]", "-map", "1:a",
            "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-t", f"{dur:.2f}",
            seg_mp4,
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        part_files.append(seg_mp4)

    concat_f = str(tmp_dir / f"{Path(out_mp4).stem}_concat.txt")
    with open(concat_f, "w") as fh:
        for pf in part_files:
            fh.write(f"file '{pf}'\n")
    subprocess.run([
        FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", concat_f,
        "-c", "copy", "-movflags", "+faststart", out_mp4
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"RENDERED: {out_mp4} ({probe_dur(out_mp4):.1f}s, {os.path.getsize(out_mp4)//(1024*1024)} MB)", flush=True)


def main():
    p1a = find_ep_mp4("part1a_ainulindale_valaquenta")
    p1b = find_ep_mp4("part1b_beginning_of_days")
    p2a = find_ep_mp4("part2a_awakening_of_the_elves")
    p2b = find_ep_mp4("part2b_feanor_and_the_silmarils")

    # === STYLE A: Deep-Dive Lore Essay ===
    style_a = [
        {"src_mp4": p1a, "src_start": 320, "badge": "LORE EXPLAINED", "eyebrow": "Cold Open · Before the One Ring", "title": "Sauron Was Only a Lieutenant",
         "narration": "Everyone who has watched The Lord of the Rings knows the terror of Sauron and the One Ring. Yet in J.R.R. Tolkien's deepest mythology, Sauron was never the true Dark Lord. Long before the Second Age, before the rings were ever forged, Sauron knelt as a servant to a far older, far more terrible power: Melkor, whom the Elves named Morgoth, the Black Foe of the World."},
        {"src_mp4": p1a, "src_start": 620, "badge": "CHAPTER I", "eyebrow": "The Timeless Halls", "title": "The First Rebellion in Creation",
         "narration": "In the beginning, Eru Iluvatar gave Melkor greater gifts of power and knowledge than any other spirit. While his brothers and sisters sang in harmony to weave the universe into being, Melkor grew impatient in the Void. He longed to wield the Flame Imperishable himself, to create life of his own, and so he wove loud, violent discord directly into the Music of Creation."},
        {"src_mp4": p1b, "src_start": 560, "badge": "CHAPTER II", "eyebrow": "Years of the Lamps", "title": "He Shattered the Shape of the World",
         "narration": "Unlike Sauron, who sought to dominate minds and empires, Morgoth waged war against the very fabric of reality. When the Valar raised the Two Lamps of Illuin and Ormal to light the Spring of Arda, Melkor struck them down in fire and ruin, breaking the symmetry of the continents forever and forcing the gods themselves to retreat across the western sea."},
        {"src_mp4": p2b, "src_start": 1820, "badge": "CHAPTER III", "eyebrow": "The Darkening of Valinor", "title": "The Death of the Two Trees",
         "narration": "Even after the Valar chained him for three long ages, Melkor returned with a subtler weapon: lies. He poisoned the hearts of the Noldor, whispered distrust between brothers, and allied with Ungoliant, the primordial spider of the Void. Together they slew Telperion and Laurelin, plunging the Undying Lands into darkness, before Melkor murdered High King Finwe and stole the three Silmarils."},
        {"src_mp4": p2b, "src_start": 2120, "badge": "WATCH FULL FILM", "eyebrow": "The First Age Begins", "title": "Watch The Silmarillion Illustrated (Parts 1–2)",
         "narration": "Every shadow in Middle-earth, from the Balrogs to the dragons to Sauron himself, was only an echo of Morgoth's ancient war. If you want to witness the entire creation of Arda and the fall of Valinor as a full illustrated cinema chronicle in fifteen languages, click the full Part One and Part Two films linked right below, and subscribe to Chronicles of Arda for Part Three."},
    ]
    assemble_segments(style_a, str(OUT / "StyleA_Essay_BeforeSauron_MorgothExplained_1080p.mp4"))
    make_thumbnail(str(REL / "shopify_merch_pack/04_luxury_mockups/mockup_melkor_hoodie.jpg"), "LORE EXPLAINED", "BEFORE SAURON", "How Morgoth Actually Broke Middle-earth", str(OUT / "StyleA_thumb.jpg"))

    # === STYLE B: Versus / Debate Video ===
    style_b = [
        {"src_mp4": p2b, "src_start": 360, "badge": "TOLKIEN DEBATE", "eyebrow": "The Great Rivalry of the Noldor", "title": "Fëanor vs. Fingolfin",
         "narration": "No rivalry in all of Tolkien's legendarium divides fans more fiercely than the two half-brothers of the House of Finwe: Feanor, the fiery genius who forged the Silmarils, and Fingolfin, the steadfast High King who stood alone before the gates of Angband. Today we compare them across craft, courage, and leadership, and let you decide who was truly the greater Elf."},
        {"src_mp4": p2b, "src_start": 980, "badge": "ROUND 1 · CRAFT", "eyebrow": "Winner: Fëanor (1–0)", "title": "Genius Never Equaled Again",
         "narration": "In sheer brilliance of mind and hand, Feanor stands untouchable. He invented the Tengwar alphabet, shaped the seeing-stones known as the Palantiri, and achieved what even the Valar could never replicate: capturing the living light of the Two Trees inside three imperishable jewels, the Silmarils. Round one belongs unmistakably to Feanor."},
        {"src_mp4": p2b, "src_start": 1270, "badge": "ROUND 2 · LEADERSHIP", "eyebrow": "Winner: Fingolfin (1–1)", "title": "The Betrayal at Losgar",
         "narration": "Yet genius without wisdom carries a terrible price. Consumed by his Oath, Feanor led the Noldor into the Kinslaying at Alqualonde, seized the white ships, and burned them on the shores of Middle-earth, stranding Fingolfin's host in the frozen north. Fingolfin refused to turn back, leading his people across the Grinding Ice of the Helcaraxe and holding the Siege of Angband for four hundred years."},
        {"src_mp4": p2a, "src_start": 1820, "badge": "ROUND 3 · COURAGE", "eyebrow": "Winner: Fingolfin (2–1)", "title": "Single Combat Against a God",
         "narration": "Feanor died fighting an army of Balrogs in fiery fury, a warrior's end. Yet Fingolfin rode alone in despair and defiance to the iron gates of Angband, challenged Morgoth himself to single combat, and wounded the Dark Lord seven times with his blade Ringil, leaving him scarred forever. So tell us in the comments right now: Team Feanor or Team Fingolfin? Let's settle this debate!"},
    ]
    assemble_segments(style_b, str(OUT / "StyleB_Versus_FeanorVsFingolfin_1080p.mp4"))
    make_thumbnail(str(REL / "part2b_feanor_and_the_silmarils/thumbnail_1280x720.jpg"), "TOLKIEN DEBATE", "FËANOR vs FINGOLFIN", "Who Was Truly the Greatest Elf?", str(OUT / "StyleB_thumb.jpg"))

    # === STYLE C: Top 5 Listicle ===
    style_c = [
        {"src_mp4": p1a, "src_start": 180, "badge": "TOP 5 LORE", "eyebrow": "Older Than the One Ring", "title": "5 Terrifying Things Older Than Sauron",
         "narration": "Sauron terrified Middle-earth for thousands of years, yet compared to the horrors of the Elder Days, he was a latecomer. Here are five terrifying forces in Tolkien's lore that existed long before the One Ring was ever dreamed of."},
        {"src_mp4": p1a, "src_start": 480, "badge": "#5", "eyebrow": "Before the World Existed", "title": "The Discord of Melkor",
         "narration": "Number five: the Discord of Melkor. Before mountains, seas, or stars existed, darkness entered creation as a cosmic corruption woven into the very Music of the Ainur, ensuring that evil would echo through every age to come."},
        {"src_mp4": p1b, "src_start": 540, "badge": "#4", "eyebrow": "The First Cataclysm", "title": "The Fall of the Two Lamps",
         "narration": "Number four: the shattering of Illuin and Ormal. Two colossal pillars of flame once lit the entire earth, until Melkor toppled them in a cataclysm of fire and boiling seas that permanently broke the world."},
        {"src_mp4": p1a, "src_start": 2680, "badge": "#3", "eyebrow": "Spirits of Shadow & Flame", "title": "The Legion of Balrogs",
         "narration": "Number three: the Balrogs of Utumno. In The Fellowship of the Ring, a single Balrog nearly destroyed the company. In the First Age, they were fallen Maiar who marched in an entire army of whips and fire under their lord Gothmog."},
        {"src_mp4": p2b, "src_start": 1840, "badge": "#2", "eyebrow": "The Spider of the Void", "title": "Ungoliant, Devourer of Light",
         "narration": "Number two: Ungoliant. Not even the Valar knew where this primordial spirit of hunger came from. She drank the sap of the Two Trees dry, grew so vast and monstrous that she trapped Morgoth himself in webs of darkness, and forced the Dark Lord to shriek for his Balrogs to save him."},
        {"src_mp4": p2b, "src_start": 2080, "badge": "#1", "eyebrow": "The First Dark Lord", "title": "Morgoth — Master of Sauron",
         "narration": "And number one: Melkor, or Morgoth himself, the fallen Vala who forged the Iron Crown and waged war against heaven and earth for millennia. Watch all of these events unfold in our full illustrated Silmarillion series right here on Chronicles of Arda, and subscribe for Part Three!"},
    ]
    assemble_segments(style_c, str(OUT / "StyleC_Top5_TerrifyingThingsOlderThanSauron_1080p.mp4"))
    make_thumbnail(str(REL / "part1b_beginning_of_days/thumbnail_1280x720.jpg"), "TOP 5 TOLKIEN LORE", "5 TERRIFYING THINGS", "Older Than Sauron in Middle-earth", str(OUT / "StyleC_thumb.jpg"))

    # === STYLE D: 60s Interactive Lore Quiz Short (9:16 Vertical!) ===
    style_d = [
        {"src_mp4": p1a, "src_start": 415, "badge": "TOLKIEN QUIZ · 1/3", "eyebrow": "Who was Sauron's TRUE master in the First Age?", "title": "3... 2... 1... MELKOR (MORGOTH)!",
         "narration": "Only true Tolkien fans get all three First Age questions right! Question one: Who was Sauron's true master in the First Age? Three, two, one... Melkor, known as Morgoth!"},
        {"src_mp4": p1b, "src_start": 840, "badge": "TOLKIEN QUIZ · 2/3", "eyebrow": "What were the names of the Two Trees of Valinor?", "title": "TELPERION & LAURELIN!",
         "narration": "Question two: What were the names of the silver and golden Two Trees that lit Valinor before the Sun and Moon? Three, two, one... Telperion and Laurelin!"},
        {"src_mp4": p2b, "src_start": 970, "badge": "TOLKIEN QUIZ · 3/3", "eyebrow": "Which Elf forged the Three Silmarils?", "title": "FËANOR! Comment Your Score (0–3) ▼",
         "narration": "Final question: Which Elven prince captured their light to forge the three Silmarils? Three, two, one... Feanor! Comment your score out of three below, and tap the related video to watch the full illustrated Silmarillion film!"},
    ]
    assemble_segments(style_d, str(OUT / "StyleD_QuizShort_3FirstAgeQuestions_9x16.mp4"), vertical=True)
    print("=== ALL 4 NEW VIDEO STYLES COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
