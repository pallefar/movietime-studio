#!/usr/bin/env python3
"""
Road to 1,000 Subscribers — Wave 1 Content Factory (Zero GPU!)
Generates:
  - 3 Mainstream LOTR Bridge Videos (with earned mid-climax British narrator Subscribe CTA + viral thumbnails):
      1. Where Did Gandalf Actually Come From? (The Secret Origin of Olórin)
      2. Why Galadriel Was Already 8,000 Years Old in Lord of the Rings
      3. Why the Balrog in Moria Was Actually a Fallen Angel
  - 5 Serialized Cliffhanger Shorts (Days 1–5 of "The Entire Silmarillion in 60s Episodes"):
      Ending each Short with a direct cliffhanger ("Subscribe for Day N+1 tomorrow!")
"""
import os
import subprocess
import textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path("/Users/te451223/Downloads/movie time")
FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
FFPROBE = str(ROOT / "node_modules/ffprobe-static/bin/darwin/arm64/ffprobe")
if not os.path.exists(FFPROBE):
    FFPROBE = "ffprobe"
KOKORO_PY = str(ROOT / "local_engines/kokoro-venv/bin/python3")
KOKORO_SCRIPT = str(ROOT / "local_engines/kokoro_tts.py")
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
OUT = REL / "road_to_1k_subs"
OUT.mkdir(parents=True, exist_ok=True)
TMP = OUT / "_tmp"
TMP.mkdir(exist_ok=True)

FONT_IMPACT = "/System/Library/Fonts/Supplemental/Impact.ttf"
FONT_GEORGIA_B = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"
FONT_GEORGIA = "/System/Library/Fonts/Supplemental/Georgia.ttf"


def fnt(sz: int, impact: bool = False, bold: bool = False):
    if impact and os.path.exists(FONT_IMPACT):
        return ImageFont.truetype(FONT_IMPACT, sz)
    p = FONT_GEORGIA_B if bold else FONT_GEORGIA
    return ImageFont.truetype(p, sz) if os.path.exists(p) else ImageFont.load_default()


def draw_stroke(draw, xy, text, font, fill, stroke=(8, 8, 12), sw=10):
    x, y = xy
    draw.text((x + 6, y + 8), text, font=font, fill=(0, 0, 0, 215))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=sw, stroke_fill=stroke)


def probe_dur(path: str) -> float:
    return float(subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ], text=True).strip())


def tts(text: str, wav: str, voice: str = "bm_george", speed: float = 1.04):
    if os.path.exists(wav) and os.path.getsize(wav) > 2000:
        return
    subprocess.run([KOKORO_PY, KOKORO_SCRIPT, "--text", text, "--voice", voice, "--speed", str(speed), "--out", wav], check=True)


def find_mp4(folder: str) -> str:
    return [str(p) for p in (REL / folder).glob("*.mp4") if "intro" not in p.name.lower()][0]


def make_viral_thumb(bg_path: str, pill: str, pill_col: tuple, l1: str, l2: str, l2_col: tuple, out_jpg: str, y_bias: float = 0.25):
    im = Image.open(bg_path).convert("RGB")
    scale = max(1280 / im.width, 720 / im.height)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
    im = im.crop(((im.width - 1280) // 2, int((im.height - 720) * y_bias), (im.width + 1280) // 2, int((im.height - 720) * y_bias) + 720))
    im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.28)).enhance(1.24).convert("RGBA")
    ov = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(720):
        a = int(210 * max(0, (y - 350) / 370.0) ** 1.15)
        d.line([(0, y), (1280, y)], fill=(8, 8, 14, a))
    im = Image.alpha_composite(im, ov)
    d = ImageDraw.Draw(im)
    pw = 24 * len(pill) + 46
    d.rounded_rectangle([48, 44, 48 + pw, 114], radius=12, fill=(*pill_col, 255))
    ptxt = (12, 12, 16, 255) if sum(pill_col) > 380 else (255, 255, 255, 255)
    d.text((70, 52), pill, font=fnt(44, impact=True), fill=ptxt)
    draw_stroke(d, (48, 456), l1, fnt(120, impact=True), (255, 255, 255), (8, 8, 12), 10)
    draw_stroke(d, (48, 574), l2, fnt(124, impact=True), l2_col, (8, 8, 12), 10)
    im.convert("RGB").save(out_jpg, "JPEG", quality=93)


def make_overlay(w: int, h: int, badge: str, l1: str, l2: str, sub_cta: bool, out_png: str):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if w > h:
        d.rectangle([0, h - 185, w, h], fill=(11, 12, 16, 205))
        d.line([(60, h - 185), (w - 60, h - 185)], fill=(200, 162, 83, 255), width=3)
        if badge:
            d.rounded_rectangle([58, 46, 58 + 25 * len(badge) + 36, 108], radius=10, fill=(200, 162, 83, 240))
            d.text((76, 56), badge, fill=(11, 12, 16, 255), font=fnt(32, bold=True))
        if sub_cta:
            d.rounded_rectangle([w - 430, 46, w - 58, 108], radius=12, fill=(214, 42, 34, 245))
            d.text((w - 402, 56), "SUBSCRIBE FOR PART IV", fill=(255, 255, 255, 255), font=fnt(30, bold=True))
        d.text((64, h - 160), l1.upper(), fill=(232, 201, 122, 255), font=fnt(24, bold=True))
        d.text((64, h - 118), l2, fill=(244, 239, 230, 255), font=fnt(48, bold=True))
    else:
        d.rectangle([0, 0, w, 365], fill=(11, 12, 16, 228))
        d.line([(90, 365), (w - 90, 365)], fill=(200, 162, 83, 255), width=4)
        d.rectangle([0, h - 300, w, h], fill=(11, 12, 16, 220))
        b0 = d.textbbox((0, 0), badge, font=fnt(36, impact=True))
        tw = b0[2] - b0[0]
        d.rounded_rectangle([(w - tw) // 2 - 26, 62, (w + tw) // 2 + 26, 122], radius=10, fill=(214, 42, 34, 255))
        d.text(((w - tw) // 2, 70), badge, fill=(255, 255, 255, 255), font=fnt(36, impact=True))
        b1 = d.textbbox((0, 0), l1, font=fnt(56, impact=True))
        d.text(((w - (b1[2] - b1[0])) // 2, 152), l1, fill=(232, 201, 122, 255), font=fnt(56, impact=True))
        b2 = d.textbbox((0, 0), l2, font=fnt(42, impact=True))
        d.text(((w - (b2[2] - b2[0])) // 2, 240), l2, fill=(244, 239, 230, 255), font=fnt(42, impact=True))
        cta = "SUBSCRIBE FOR TOMORROW'S EPISODE ▼"
        b3 = d.textbbox((0, 0), cta, font=fnt(36, bold=True))
        d.text(((w - (b3[2] - b3[0])) // 2, h - 190), cta, fill=(232, 201, 122, 255), font=fnt(36, bold=True))
    im.save(out_png, "PNG")


def render_video_from_segs(segs: list[dict], out_mp4: str, vertical: bool = False):
    if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 500_000:
        print("Already rendered:", out_mp4, flush=True)
        return
    w, h = (1080, 1920) if vertical else (1920, 1080)
    parts = []
    for i, s in enumerate(segs):
        wav = str(TMP / f"{Path(out_mp4).stem}_{i:02d}.wav")
        ov = str(TMP / f"{Path(out_mp4).stem}_{i:02d}.png")
        pmp4 = str(TMP / f"{Path(out_mp4).stem}_{i:02d}.mp4")
        tts(s["narration"], wav)
        dur = probe_dur(wav) + 0.5
        make_overlay(w, h, s["badge"], s["l1"], s["l2"], s.get("sub_cta", False), ov)
        vf = (
            f"[0:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps=24[bg];"
            f"[bg][2:v]overlay=0:0,fade=t=in:st=0:d=0.35,fade=t=out:st={max(0.2, dur - 0.35):.2f}:d=0.35[v]"
        )
        subprocess.run([
            FFMPEG, "-y", "-ss", str(s["src_start"]), "-t", f"{dur:.2f}", "-i", s["src_mp4"],
            "-i", wav, "-i", ov,
            "-filter_complex", vf, "-map", "[v]", "-map", "1:a",
            "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-t", f"{dur:.2f}", pmp4,
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        parts.append(pmp4)
    cf = str(TMP / f"{Path(out_mp4).stem}.txt")
    open(cf, "w").write("\n".join(f"file '{p}'" for p in parts))
    subprocess.run([FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", cf, "-c", "copy", "-movflags", "+faststart", out_mp4],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"RENDERED: {Path(out_mp4).name} ({probe_dur(out_mp4):.1f}s)", flush=True)


def main():
    p1a = find_mp4("part1a_ainulindale_valaquenta")
    p1b = find_mp4("part1b_beginning_of_days")
    p2a = find_mp4("part2a_awakening_of_the_elves")
    p2b = find_mp4("part2b_feanor_and_the_silmarils")
    p3a = find_mp4("part3a_flight_of_the_noldor")
    p3c = find_mp4("part3c_return_of_the_noldor")

    # === 3 MAINSTREAM LOTR BRIDGE VIDEOS ===
    # Bridge 1: Gandalf's Secret Origin (Olórin)
    render_video_from_segs([
        {"src_mp4": p1a, "src_start": 1600, "badge": "LOTR SECRET ORIGIN", "l1": "Before He Was Gandalf the Grey", "l2": "He Was an Angelic Spirit Named Olórin",
         "narration": "Most fans think of Gandalf as a wise old wizard wandering Middle-earth with a wooden staff. Yet in The Silmarillion, Tolkien reveals a breathtaking truth: Gandalf is older than the Sun, older than the Moon, and older than the earth itself. Before he ever wore grey robes, he was an immortal Maia spirit in Valinor named Olorin."},
        {"src_mp4": p1a, "src_start": 2380, "badge": "VALAQUENTA", "l1": "Wisest of the Maiar", "l2": "Student of Nienna, Lady of Pity",
         "narration": "In the Undying Lands, Olorin walked unseen among the Elves, planting visions of hope and wisdom in their hearts. He learned not from warriors, but from Nienna, the Vala who wept for the grief of the world, teaching him the pity and patience that would one day save Frodo and Middle-earth."},
        {"src_mp4": p1b, "src_start": 920, "badge": "THE MISSION", "l1": "Why He Feared Sauron", "l2": "Sent Across the Sea to Stand Against Shadow", "sub_cta": True,
         "narration": "When Manwe chose Olorin to sail to Middle-earth to oppose Sauron, Olorin actually protested that he was too weak and feared Sauron's power. Manwe answered that was the very reason he must go. If you want to watch the entire First Age and Valaquenta brought to life as a full illustrated cinema series, subscribe to Chronicles of Arda right now — and at one thousand subscribers, we are unlocking our full First Age Illustrated Art Book for free!"},
    ], str(OUT / "Bridge1_GandalfSecretOrigin_1080p.mp4"))
    make_viral_thumb(str(REL / "part1a_ainulindale_valaquenta/ab_thumbnails/thumb_C_minimal_textless.jpg"), "LOTR ORIGIN", (236, 186, 72), "GANDALF'S", "TRUE ORIGIN", (255, 214, 96), str(OUT / "Bridge1_thumb.jpg"))

    # Bridge 2: Why Galadriel Was 8,000 Years Old
    render_video_from_segs([
        {"src_mp4": p2a, "src_start": 1950, "badge": "LOTR SECRET ORIGIN", "l1": "Older Than the Sun & Moon", "l2": "Galadriel Saw the Light of the Two Trees",
         "narration": "When Frodo met Galadriel in Lothlorien, he stood before one of the oldest beings left in Middle-earth. Galadriel was born over eight thousand years earlier in the bliss of Valinor, before the Sun or Moon even existed, when the world was lit by the silver and golden Two Trees."},
        {"src_mp4": p2b, "src_start": 960, "badge": "THE SILMARILS", "l1": "The Hair That Inspired Fëanor", "l2": "Why She Refused Him Three Times",
         "narration": "Her hair was said to have trapped the mingled gold and silver light of Laurelin and Telperion. Three times her uncle Feanor begged her for a single strand to craft his greatest work, and three times Galadriel saw the pride in his heart and refused him — yet centuries later, she gladly gave three strands to Gimli the Dwarf."},
        {"src_mp4": p3a, "src_start": 2080, "badge": "THE GRINDING ICE", "l1": "Crossing the Helcaraxë", "l2": "Watch Her Full First Age Journey", "sub_cta": True,
         "narration": "Defying the Ban of the Valar, Galadriel marched across the freezing Grinding Ice of the Helcaraxe into Middle-earth, enduring the wars of the First Age long before the One Ring was ever forged. Subscribe to Chronicles of Arda right now so you don't miss Part Four, and watch our full illustrated Silmarillion Parts One through Three linked right below!"},
    ], str(OUT / "Bridge2_Galadriel8000Years_1080p.mp4"))
    make_viral_thumb(str(REL / "shopify_merch_pack/02_character_apparel_and_posters/galadriel_art_only_4500x5400.png"), "LOTR LORE", (236, 186, 72), "8,000 YEARS", "OLD", (255, 214, 96), str(OUT / "Bridge2_thumb.jpg"), y_bias=0.12)

    # Bridge 3: Why the Balrog in Moria Was a Fallen Angel
    render_video_from_segs([
        {"src_mp4": p1a, "src_start": 2670, "badge": "LOTR SECRET ORIGIN", "l1": "Durin's Bane in Moria", "l2": "The Balrog Was Once an Angelic Maia",
         "narration": "When the Fellowship faced the Balrog on the Bridge of Khazad-dum, they weren't fighting a mindless subterranean monster. In Tolkien's Silmarillion, Balrogs are Valaraukar — angelic spirits of fire, the exact same divine order of beings as Gandalf and Sauron, corrupted by Morgoth before the dawn of time."},
        {"src_mp4": p3c, "src_start": 830, "badge": "FIRST AGE WAR", "l1": "Gothmog & The Legion of Fire", "l2": "They Slew the Greatest Elf Who Ever Lived",
         "narration": "In the First Age, Balrogs did not hide alone in the dark. Led by their lord Gothmog, they marched in a terrifying legion of whips and shadow, rescuing Morgoth from Ungoliant and cutting down Feanor himself in the Battle-Under-Stars. The Balrog Gandalf fought was simply one of the last survivors who fled beneath the mountains after the War of Wrath."},
        {"src_mp4": p3c, "src_start": 1020, "badge": "WATCH FULL FILM", "l1": "Witness Fëanor vs. The Balrogs", "l2": "Subscribe for Part IV — Fall of Fingolfin", "sub_cta": True,
         "narration": "Every time Gandalf says 'You cannot pass', you are watching two ancient cosmic spirits from before the creation of the world collide. Subscribe to Chronicles of Arda now to watch the entire Silmarillion animated in full cinema — Part Three C is live right now!"},
    ], str(OUT / "Bridge3_BalrogFallenAngel_1080p.mp4"))
    make_viral_thumb(str(REL / "part3c_return_of_the_noldor/thumbnail_1280x720.jpg"), "LOTR SECRET", (218, 48, 36), "FALLEN", "ANGEL", (255, 118, 72), str(OUT / "Bridge3_thumb.jpg"))

    # === DAYS 1–5 SERIALIZED CLIFFHANGER SHORTS (9:16) ===
    DAYS = [
        ("Day01_MusicOfCreation.mp4", p1a, 140, "SILMARILLION · DAY 1", "HOW GOD SANG", "THE UNIVERSE INTO BEING",
         "The entire Silmarillion in sixty seconds a day — Day One! Before Middle-earth, before the One Ring, there was only Eru Iluvatar and the angelic Ainur. Together they sang the universe into existence as a cosmic symphony — until one spirit rebelled and broke the song. Subscribe right now for Day Two tomorrow, when Melkor's rebellion begins!"),
        ("Day02_MelkorRebellion.mp4", p1a, 420, "SILMARILLION · DAY 2", "THE FIRST DARK LORD", "BEFORE SAURON",
         "The entire Silmarillion in sixty seconds a day — Day Two! Before Sauron ever forged a Ring, his master Melkor tried to hijack the Music of Creation itself. Twice God answered him with a deeper theme, until the Third Theme conceived Elves and Men. Melkor descended into the new world swearing to conquer it. Subscribe for Day Three tomorrow: the shattering of the Two Lamps!"),
        ("Day03_TwoLampsFall.mp4", p1b, 550, "SILMARILLION · DAY 3", "BEFORE THE SUN", "THE TWO LAMPS FELL",
         "The entire Silmarillion in sixty seconds a day — Day Three! Long before the Sun existed, the Valar lit the earth with two colossal pillars of flame, Illuin and Ormal. In secret, Melkor built his fortress Utumno in the north and struck both lamps down, breaking the continents forever. Subscribe for Day Four tomorrow: the birth of the Two Trees and the secret creation of the Dwarves!"),
        ("Day04_TwoTreesAndDwarves.mp4", p1b, 1540, "SILMARILLION · DAY 4", "THE TWO TREES &", "FORBIDDEN DWARVES",
         "The entire Silmarillion in sixty seconds a day — Day Four! Retreating to Valinor, Yavanna sang the silver and golden Two Trees into bloom. Meanwhile, impatient for students, the smith-god Aule secretly carved the Seven Fathers of the Dwarves beneath the mountains — forcing God himself to intervene. Subscribe for Day Five tomorrow: Feanor forges the three Silmarils!"),
        ("Day05_FeanorAndSilmarils.mp4", p2b, 970, "SILMARILLION · DAY 5", "GREATER THAN", "THE ONE RING",
         "The entire Silmarillion in sixty seconds a day — Day Five! Capturing the living light of the Two Trees inside three crystal jewels, Feanor forged the Silmarils — treasures so radiant that even the Dark Lord Morgoth coveted them above all things. Subscribe right now for Day Six tomorrow, when Ungoliant devours the light of the world!"),
    ]
    for fn, src, st, badge, l1, l2, nar in DAYS:
        render_video_from_segs([{"src_mp4": src, "src_start": st, "badge": badge, "l1": l1, "l2": l2, "narration": nar}],
                               str(OUT / fn), vertical=True)
    print("=== ROAD TO 1,000 SUBSCRIBERS WAVE 1 COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
