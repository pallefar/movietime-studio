#!/usr/bin/env python3
"""
Builds src/lib/video-styles.json, the list behind the Video Styles page, from clones of the style packs.
It only reads their text files and never runs their code.

    python3 scripts/build_video_styles.py <folder with the clones stickman, explainer, bb and animate>

To move a pack to a newer version: check out that commit, look through what changed, run this, and commit the result.
"""
import html, json, re, subprocess, sys
from pathlib import Path

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "src" / "lib" / "video-styles.json"
commit = lambda d: subprocess.check_output(["git", "-C", str(SRC / d), "rev-parse", "HEAD"], text=True).strip()
clean = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s))).strip()


def cut(text, limit=170):
    text = clean(text)
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0].rstrip(",;:") + "\u2026"


# Names of other studios and games are left out. "clips" styles become Shot Lab films, the others are drawn in code.
# "art" means the style needs pictures from an image model to look like its samples.
STICKMAN = [
    ("A1", "Classic black and white", "clips", "dark-theme-demo.gif", "Black ink on white, or white on black, with a few bright accents. For ideas that need a clear picture."),
    ("A2", "Modern pop", "clips", "style-2a-demo.gif", "One character in a red beanie, in clean tech scenes or colourful stories."),
    ("A3", "Prehistoric cave", "clips", "style-3-demo.gif", "Rough lines and big reactions. Dark comedy about people who never change."),
    ("A4", "Cozy storytelling", "clips", "style-4-cozy-cafe.gif", "Everyday places, gentle light and small gestures. For warm stories."),
    ("A5", "Historical cartoon", "clips", "style-5-japan-hero.gif", "Bold outlines and period costumes. For humorous history."),
    ("A6", "Amber noir", "clips", "style-6-amber-noir-flow.gif", "Warm lamplight and deep shadows in a layered city. For what-if stories with a twist."),
    ("A7", "Rubber hose", "clips", "style-7-rubber-hose.gif", "1930s cartoon movement with ink outlines and painted sets. For absurd comedy and music."),
    ("A8", "Painted countryside", "clips", "style-8-graphic-novel.gif", "Gouache landscapes with simple figures. For travel and everyday adventures."),
    ("A9", "Voxel sandbox", "clips", "style-9-voxel-sandbox.gif", "A block world with a cube-headed hero. For short quests and puzzles."),
    ("A10", "Paper stop motion", "clips", "a10-paper-stop-motion-letter.gif", "Cut paper with visible fibres and shadows. For fables without dialogue."),
    ("B1", "Minimal line art", "art", "b1-minimal-handdrawn.gif", "Thin lines on near-white paper with key words. For explainers."),
    ("B2", "Colourful hand-drawn", "art", "b2-colorful-sleep.gif", "Fine ink and soft colour. For everyday psychology."),
    ("B3", "Retro TV", "code", "b3-tv-night-signal.gif", "Glowing figures on a dark old screen. For curious facts and small mysteries."),
    ("B4", "Survival thriller", "art", "b4-dispatch.gif", "Half-lit threats and close-ups. For survival rules and urban legends."),
    ("B5", "Presenter explainer", "art", "b5-character-explainer.gif", "A drawn presenter with bold black and red type."),
    ("B6", "Meme story", "art", "b6-dynamic-meme-dandelion-16x9.gif", "Big heads, slim limbs and painted scenery. For strange true stories."),
    ("B7", "Pixel theater", "code", "b7-pixel-theater.gif", "Crisp pixel art. For stories about choices, with a twist."),
    ("B8", "Greek mythology", "art", "b8-midas-approved-r3-v1.gif", "Painted gods and heroes in layered scenes."),
    ("B9", "Whiteboard", "code", "b9-bridge.gif", "One pen draws the whole explanation on white."),
    ("B10", "Slice of life", "code", "b10-warm-dinner-16x9.gif", "Softly lit white figures and no narrator. For quiet, thoughtful moments."),
    ("B11", "Mind games", "code", "b11-1.gif", "Tense decisions in low light. For psychology and bias."),
    ("B12", "Parallax animation", "code", "b12-1.gif", "Layered ink scenes told by sound alone, without words."),
    ("B13", "Deadpan history", "code", "b13-1.gif", "Solemn rulers with terrible ideas."),
    ("B14", "Day-by-day survival", "code", "b14-1.gif", "A day counter, one problem and one useful item."),
    ("B15", "Storybook economics", "code", "b15-1.gif", "Prices that smile and bills that grow legs. For money explained."),
]


def stickman():
    for id, name, kind, gif, about in STICKMAN:
        path = f"assets/readme/previews/{gif}"
        assert (SRC / "stickman" / path).exists(), path
        yield {"id": id, "name": name, "about": about, "group": "Stickman", "kind": kind, "preview": path}


def explainer():
    for file in sorted((SRC / "explainer/styles").glob("*/style.json"), key=lambda f: json.loads(f.read_text())["order"]):
        s = json.loads(file.read_text())
        card = f"docs/cards/{s['id']}.webp"
        yield {
            "id": s["id"],
            "name": clean(s["titleEn"]),
            "about": cut(s.get("taglineEn") or "For " + ", ".join(s["bestForEn"])),
            "group": clean(s["stationTitleEn"]),
            "kind": "code",
            "preview": card if (SRC / "explainer" / card).exists() else None,
        }


BB_NAMES = {
    "arc-match": "Arc match cuts", "ascii": "Text characters", "drawnworld": "Drawn world", "filmroom": "Film room", "goldenage": "Golden-age cartoon",
    "hudson": "Romantic landscape", "ink": "Ink wash", "op": "Op art", "pop": "Pop art", "popup": "Pop-up book", "qinglu": "Blue-green landscape",
    "riso": "Risograph print", "rubberhose": "Rubber hose cartoon", "swiss": "Swiss poster type", "toy3d": "Toy 3D", "y2k": "Y2K chrome",
}


def bb():
    group = None
    for block in re.split(r"(?=^### )|(?=<td )", (SRC / "bb/README.md").read_text(), flags=re.M):
        head = re.match(r"### (.+?) · \d+ styles?", block)
        if head:
            group = clean(head[1])
        m = re.search(r"<code>([\w-]+)</code></b><br>\s*<sub>(.+?)</sub>", block, re.S)
        if not m or not group or not (SRC / "bb/skills/bb-video/styles" / m[1]).is_dir():
            continue
        image = re.search(r'src="(examples/[^"]+)"', block)
        yield {"id": m[1], "name": BB_NAMES.get(m[1], m[1].replace("-", " ").capitalize()), "about": cut(m[2].split("·")[0]), "group": group, "kind": "code", "preview": image[1] if image else None}


def animate():
    root = "plugins/animate/skills/animate/styles"
    for row in re.findall(r"^\| \[([\w-]+)\]\([^)]*\) \| (.+?) \|", (SRC / "animate" / root / "README.md").read_text(), re.M):
        yield {"id": row[0], "name": row[0].replace("-", " ").capitalize(), "about": cut(row[1].replace("a manim-style", "a")[:1].upper() + row[1].replace("a manim-style", "a")[1:]), "group": "Hand-made looks", "kind": "code", "preview": f"{root}/{row[0]}/sample.png"}


# id, name, repository, folder of the skill, download in MB, folders that only hold the pack's own gallery, folder with a
# package-lock.json, other npm packages it needs, styles
PACKS = [
    ("stickman", "Stickman Video Director", "doorlessai/stickman-video-director", "skills/directing-stickman-videos", 850, ["assets/readme", "docs"], "skills/directing-stickman-videos", [], stickman),
    ("explainer", "Explainer Video", "doorlessai/explainer-video", "skills/explainer-video", 110, ["docs/thumbnails", "docs/trailer", "docs/demos"], ".", [], explainer),
    ("bb", "BB Video", "BubbleBrainBB/BB-Video", "skills/bb-video", 60, [], None, [], bb),
    ("animate", "Animate", "cth9191/animate", "plugins/animate/skills/animate", 200, [], None, ["playwright@1.66.1"], animate),
]
packs = []
for id, name, repo, skill, megabytes, skip, lock, npm, styles in PACKS:
    assert (SRC / id / skill / "SKILL.md").exists() and "MIT License" in (SRC / id / "LICENSE").read_text()
    found = list(styles())
    assert len({s["id"] for s in found}) == len(found)
    packs.append({"id": id, "name": name, "repo": repo, "commit": commit(id), "licence": "MIT", "skill": skill, "megabytes": megabytes, "skip": skip, "lock": lock, "npm": npm, "styles": found})
    print(id, len(found), "without preview:", [s["id"] for s in found if not s["preview"]])
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(json.dumps(packs, indent=1, ensure_ascii=False) + "\n")
