#!/usr/bin/env python3
"""
Chronicles of Arda — Part VI (*Túrin Turambar — The Children of Húrin*)
Broadcast 1080p Master Assembler, Visual QA Integrator, Single-Voice Audio Master,
High-CTR Thumbnails, 3x 9:16 Vertical Shorts & Cloud Studio R2/D1 Sync.

Strict Quality Rules Enforced:
  - Strips ANY native audio (-an) from MLX video clips so double-voice is impossible.
  - Outputs 1 single stereo Broadcast Master AAC audio track (-14 LUFS, 48kHz, 192kbps).
  - Never overwrites locked series_canon portraits or dlg_*.wav files.
  - Quarantines any clip flagged by visual QA and substitutes a smooth Ken Burns motion plate.
"""
import argparse
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
EP6_ID = "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-Part6-Assembler/1.0"

OUT_ROOT = WORKSPACE / "exports/part6_turin_turambar"
CLIPS_DIR = OUT_ROOT / "clips"
QA_DIR = OUT_ROOT / "qa"
AUDIO_DIR = OUT_ROOT / "audio"
SCENES_DIR = OUT_ROOT / "scenes_1080p"
SHORTS_DIR = OUT_ROOT / "shorts"
THUMBS_DIR = OUT_ROOT / "thumbnails"

KOKORO_PY = WORKSPACE / "local_engines/kokoro-venv/bin/python3"
KOKORO_DIR = WORKSPACE / "local_engines/kokoro-models"
FFMPEG = "ffmpeg"

# 24 Canonical Tolkien Scenes for Part VI: Túrin Turambar — The Children of Húrin
# Each narration beat is tuned to ~24-30 seconds at 0.93x speed (matching 6 x ~4s MLX clips per scene!)
PART6_SCENES = [
    {
        "n": 1,
        "act": "ACT I · THE DOOM OF HÚRIN",
        "title": "The Seat of Húrin on Thangorodrim",
        "foley": "battle_wind",
        "narration": (
            "After the ruin of the Battle of Unnumbered Tears, Morgoth brought Húrin the Steadfast "
            "before the iron throne of Angband. Because Húrin would neither break nor reveal the hidden "
            "way to Gondolin, the Dark Lord bound him upon a high stone seat atop Thangorodrim, and laid "
            "a shadow of malice upon all his house. From that bitter peak, Húrin was forced to behold "
            "with Morgoth's own eyes every sorrow that would befall his children in Beleriand."
        ),
    },
    {
        "n": 2,
        "act": None,
        "title": "Winter Shadow in Dor-lómin",
        "foley": "rain_hearth",
        "narration": (
            "In snowbound Dor-lómin, Lady Morwen Eledhwen endured the rule of Easterling invaders in "
            "proud silence, guarding her young son Túrin and the child still unborn within her. Fearing "
            "that her boy would be taken into thralldom, she lifted the ancient Dragon-helm of Hador "
            "from its cedar chest and made a hard resolve. At grey dawn, without a single tear, Morwen "
            "sent eight-year-old Túrin south through the snow toward the hidden realm of Doriath."
        ),
    },
    {
        "n": 3,
        "act": None,
        "title": "The Girdle of Melian",
        "foley": "valinor_harp",
        "narration": (
            "Across frozen moors and ice-choked rivers, young Túrin and his aged guides wandered until "
            "they reached the enchanted borders of the Girdle of Melian. Lost and starving inside the "
            "silver twilight mist, their hope nearly died—until a clear Elven horn rang through the "
            "ancient beeches. Out of the fog stepped Beleg Strongbow, captain of the marches, who fed "
            "the boy lembas and led him across the stone bridge of Esgalduin into Menegroth."
        ),
    },
    {
        "n": 4,
        "act": None,
        "title": "Foster-Son of King Thingol",
        "foley": "valinor_harp",
        "narration": (
            "Beneath the vaulted stone canopies of the Thousand Caves, King Thingol and Queen Melian "
            "received the heir of Húrin with quiet honor. Seeing the unyielding pride in the child's grey "
            "eyes, Thingol took Túrin as his own foster-son, though Melian looked upon him with deep "
            "foreboding, for she perceived the shadow of Morgoth already coiling around his fate. Still, "
            "for a season of grace, the boy grew tall beneath the starlit lamps of Doriath."
        ),
    },
    {
        "n": 5,
        "act": "ACT II · THE OUTLAW & THE HELM",
        "title": "Marches of Dimbar with Beleg",
        "foley": "battle_wind",
        "narration": (
            "Years passed, and tidings from Dor-lómin fell utterly silent. Restless with grief for his "
            "mother and the sister he had never seen, Túrin took up the gleaming Dragon-helm and rode to "
            "the northern marches of Dimbar beside Beleg Cúthalion. Through winter raids and pine-dark "
            "ambushes, the mortal warrior and the Sindarin archer forged an unbreakable brotherhood, "
            "driving back the iron-helmed Orcs of Angband from the borders of the woods."
        ),
    },
    {
        "n": 6,
        "act": None,
        "title": "The Quarrel with Saeros",
        "foley": "rain_hearth",
        "narration": (
            "Yet the curse of Angband needed no Orc blade to strike inside Menegroth. Returning dust-stained "
            "from the border wars, Túrin was mocked at the King's feast by the proud councillor Saeros, "
            "who sneered at the mortal women of Dor-lómin. In sudden wrath Túrin hurled a golden goblet "
            "across the board, and when Saeros ambushed him in the beech woods at dawn, Túrin disarmed "
            "him and drove him in flight—until Saeros slipped at a rocky chasm and plunged to his death."
        ),
    },
    {
        "n": 7,
        "act": None,
        "title": "Captain of the Gaurwaith",
        "foley": "battle_wind",
        "narration": (
            "Too proud to await Thingol's pardon, Túrin fled beyond the Girdle into the rain-swept "
            "wilderness, where he fell among the ragged human outlaws known as the Gaurwaith. Stepping "
            "into their smoky camp with bare steel, he claimed their leadership and turned their blades "
            "against the servants of Morgoth instead of helpless homesteads. Meanwhile in Menegroth, "
            "Thingol cleared Túrin's name and granted Beleg the black meteoric sword Anglachel to seek him."
        ),
    },
    {
        "n": 8,
        "act": None,
        "title": "Amon Rûdh and Mîm the Petty-Dwarf",
        "foley": "rain_hearth",
        "narration": (
            "In the autumn moors south of Brethil rose the red-heathered dome of Amon Rûdh, the Bald Hill. "
            "There Túrin's men captured Mîm, one of the last of the Petty-dwarves, who traded shelter inside "
            "his hidden stone halls of Bar-en-Danwedh to save his life. Though Túrin spoke gently to the "
            "ancient dwarf in the torchlit caverns, bitter resentment smoldered in Mîm's heart—waiting "
            "for the coming of an Elf he hated even more."
        ),
    },
    {
        "n": 9,
        "act": None,
        "title": "The Land of Bow and Helm",
        "foley": "battle_wind",
        "narration": (
            "Through biting winter snow, Beleg Strongbow climbed Amon Rûdh bearing both Thingol's pardon "
            "and the Dragon-helm of Dor-lómin. Though Túrin refused to return to Doriath, Beleg chose "
            "loyalty over safety and stayed at his friend's side. Together they forged the Land of Bow and "
            "Helm, striking fear into Morgoth's spies—until Mîm crept out beneath a pale moon and sold "
            "the secret stair of Bar-en-Danwedh to the Orcs of Angband."
        ),
    },
    {
        "n": 10,
        "act": None,
        "title": "Betrayal on the Bald Hill",
        "foley": "battle_wind",
        "narration": (
            "In the dead of night, iron legions poured through the hidden dwarf-tunnels of Amon Rûdh. "
            "Outnumbered in flame and shadow, Túrin and Beleg fought back-to-back upon the red crags until "
            "a heavy iron net dragged Túrin down in chains. Left for dead among the slain, wounded Beleg "
            "drove treacherous Mîm from the summit at dawn, bound his bleeding shoulder, and swore he would "
            "follow the Orc trail even to the iron gates of Angband."
        ),
    },
    {
        "n": 11,
        "act": "ACT III · THE BLACK SWORD",
        "title": "Taur-nu-Fuin and the Fateful Night",
        "foley": "battle_wind",
        "narration": (
            "Inside the nightmare pines of Taur-nu-Fuin, Beleg met Gwindor of Nargothrond, a gaunt escaped "
            "thrall of Morgoth's mines. Under roaring thunder and pouring rain, the two Elves slew the Orc "
            "sentries and bore senseless Túrin into a dark thicket. As Beleg knelt to sever the iron shackles, "
            "the dark meteoric blade Anglachel slipped and pricked Túrin's foot. Waking in blind terror of "
            "his captors, Túrin seized the sword in the pitch dark—and a single lightning flash revealed "
            "the face of his dearest friend."
        ),
    },
    {
        "n": 12,
        "act": None,
        "title": "The Pools of Ivrin",
        "foley": "valinor_harp",
        "narration": (
            "Turned to stone by a grief beyond speech, Túrin laid Beleg to rest with his great yew bow "
            "Belthronding and followed Gwindor like a shadow down from the haunted north. Only when they "
            "reached the crystal waterfalls and shimmering emerald Pools of Ivrin did the spell of numbness "
            "break. Drinking from those pure waters beneath the Mountains of Shadow, Túrin wept at last "
            "for Beleg Strongbow, and set his face southward with Gwindor toward hidden Nargothrond."
        ),
    },
    {
        "n": 13,
        "act": None,
        "title": "Mormegil of Nargothrond",
        "foley": "valinor_harp",
        "narration": (
            "Behind the roaring waters of the river Narog stood the carved subterranean stronghold of "
            "Nargothrond. There the Elven smiths reforged black Anglachel with pale fire along its edges, "
            "and Túrin named it Gurthang—Iron of Death. Rising in power as Mormegil, the Black Sword, he "
            "won the troubled heart of Princess Finduilas and swayed King Orodreth to abandon secrecy, "
            "raising a colossal arched stone bridge across the Narog against Gwindor's solemn plea."
        ),
    },
    {
        "n": 14,
        "act": None,
        "title": "The Warning of Lord Ulmo",
        "foley": "battle_wind",
        "narration": (
            "Before autumn faded, two sea-cloaked Elves—Gelmir and Arminas—crossed the great stone bridge "
            "bearing an urgent prophecy from Ulmo, Lord of Waters: shut the doors of Nargothrond and cast "
            "the bridge into the river, or ruin will march from the north. Proud Túrin dismissed their "
            "counsel as cowardice. Yet even as he spoke, yellow sulfur rose over Talath Dirnen, and "
            "Glaurung the Father of Dragons crawled forth at the head of Angband's host."
        ),
    },
    {
        "n": 15,
        "act": "ACT IV · THE DRAGON'S SPELL",
        "title": "The Field of Tumhalad",
        "foley": "battle_wind",
        "narration": (
            "On the open plain of Tumhalad, the glittering cavalry of Nargothrond was trapped between an "
            "iron wall of Orc spears and rivers of blinding dragon-fire. King Orodreth fell in the ashes, "
            "and Túrin cut through the inferno in his dwarf-mask to lift mortally wounded Gwindor from "
            "the burning grass. With his dying breath, Gwindor begged him to save Finduilas—for she alone "
            "stood between Túrin and his doom. Racing back to the cliffs, Túrin saw the unbroken bridge "
            "carrying fire and Orcs straight into the city."
        ),
    },
    {
        "n": 16,
        "act": None,
        "title": "The Spell of Glaurung",
        "foley": "battle_wind",
        "narration": (
            "Before the shattered doors of Nargothrond, captives were driven in chains across the smoking "
            "bridge while Finduilas cried Túrin's name in despair. Charging forward with Gurthang raised, "
            "Túrin was suddenly frozen to the marrow as colossal Glaurung uncoiled and locked him in his "
            "golden serpent gaze. Whispering venomous lies that Morwen and Nienor starved in Dor-lómin, "
            "the dragon twisted Túrin's heart—and when the spell broke, Túrin rode blindly north into the "
            "snow, leaving Finduilas to her fate."
        ),
    },
    {
        "n": 17,
        "act": None,
        "title": "Too Late in Frozen Dor-lómin",
        "foley": "rain_hearth",
        "narration": (
            "Through howling blizzards, Túrin reached the lands of his childhood only to find his father's "
            "timber hall abandoned to cold ash and drifting snow. Storming into the smoky mead-hall of the "
            "Easterling usurper Brodda, he learned the bitter truth from his pale kinwoman Aerin: Morwen "
            "and Nienor had fled safely to Doriath years before. Realizing too late how Glaurung had "
            "deceived him while Finduilas perished, Túrin unleashed black Gurthang in terrible wrath and "
            "fled south toward the woods of Brethil."
        ),
    },
    {
        "n": 18,
        "act": "ACT V · MASTER OF DOOM",
        "title": "The Mound of Finduilas",
        "foley": "rain_hearth",
        "narration": (
            "Beneath the quiet emerald canopies of Brethil, the Woodmen halted Túrin before a fresh green "
            "turf mound crowned with white forest blossoms—Haudh-en-Elleth, where Orcs had slain Finduilas "
            "at the Crossings of Teiglin. Collapsing to his knees upon the cold earth, Túrin was carried by "
            "gentle Brandir the Lame into the hill-fortress of Ephel Brandir. Seeking at last to outrun "
            "his shadow, he cast away his old names and called himself Turambar—Master of Doom."
        ),
    },
    {
        "n": 19,
        "act": None,
        "title": "Morwen and Nienor in the Dragon-Mist",
        "foley": "battle_wind",
        "narration": (
            "Yet out of Doriath came Lady Morwen and her golden-haired daughter Nienor, riding with "
            "Mablung's Elven escort in desperate search of Túrin. Near the ruined cliffs of Nargothrond, "
            "Glaurung slid into the boiling Narog and raised a blinding wall of foul dragon-vapor. "
            "Morwen vanished into the fog, and atop the misty hill of Amon Ethir, Nienor stood alone "
            "before the Great Worm's horned head—where Glaurung erased every memory of her name and past, "
            "sending her fleeing barefoot through the storm."
        ),
    },
    {
        "n": 20,
        "act": None,
        "title": "Turambar and Níniel",
        "foley": "valinor_harp",
        "narration": (
            "During a violent summer thunderstorm, Turambar discovered the trembling, nameless maiden "
            "weeping upon Finduilas's green mound and wrapped her in his grey cloak. Naming her Níniel, "
            "Tear-maiden, he brought her to Brandir's firelit house, where she slowly learned speech "
            "anew. Unaware of their shared blood, brother and sister fell in love beneath the golden "
            "birches of Brethil and wed in fleeting peace—until far to the south, Glaurung stirred atop "
            "his stolen hoard and scented Húrin's children."
        ),
    },
    {
        "n": 21,
        "act": "ACT VI · CABED-EN-ARAS",
        "title": "The Coming of Glaurung",
        "foley": "battle_wind",
        "narration": (
            "A red glare lit the southern horizon as ancient oak woods burst into flame beneath Glaurung's "
            "crawling scales. While ash drifted like grey snow over Ephel Brandir, Túrin strapped black "
            "Gurthang across his back, kissed weeping Níniel farewell, and marched with young Hunthor to "
            "the sheer gorge of Cabed-en-Aras. Climbing down slick mossy cliffs into the thundering chasm "
            "of the Teiglin, they waited in the wet dark as the Great Worm's fiery ridge crested the rim."
        ),
    },
    {
        "n": 22,
        "act": None,
        "title": "The Slaying of Glaurung",
        "foley": "battle_wind",
        "narration": (
            "Spanning the roaring abyss like a mountain of blazing iron, Glaurung showered sparks and "
            "falling stones into the gorge, striking Hunthor down into the waters. Alone against the wet "
            "rock wall, Túrin leaped out onto a narrow ledge directly beneath the dragon's pale unarmored "
            "belly. With both hands on the hilt, he drove black Gurthang upward to the crossguard. As "
            "Glaurung thrashed in earth-shattering agony, toxic black blood burned Túrin's hand and cast "
            "him senseless on the brink."
        ),
    },
    {
        "n": 23,
        "act": None,
        "title": "The Dying Revelation",
        "foley": "rain_hearth",
        "narration": (
            "At ash-veiled dawn, Níniel ran frantically through scorched trees to bind fallen Túrin's "
            "burned hand. Beside the cliff edge, dying Glaurung opened one dimming golden eye and spoke "
            "his final poisoned truth—lifting the shadow of amnesia in a single blinding flash. In "
            "shattering horror, Nienor remembered Dor-lómin, Morwen, and the brother she had married. "
            "Whispering farewell to unconscious Túrin, she leaped from Cabed-en-Aras into the white "
            "roaring river forever."
        ),
    },
    {
        "n": 24,
        "act": None,
        "title": "The Voice of Gurthang & Stone of the Hapless",
        "foley": "valinor_harp",
        "narration": (
            "When Mablung of Doriath arrived to confirm every devastating word, the Doom of Morgoth "
            "closed around the last of Húrin's children. Fleeing back to the silent brink of Cabed-en-Aras, "
            "Túrin planted black Gurthang upright in the scorched earth and asked whether the iron blade "
            "would slay him swiftly—and from the sword came a cold voice answering, Yea. There Túrin "
            "Turambar fell, and Gurthang broke beneath him; and the Elves raised the grey Stone of the "
            "Hapless above the silver gorge, beneath the timeless stars of the First Age."
        ),
    },
]


def load_token() -> str:
    tok = (os.environ.get("WORKER_API_TOKEN") or "").strip()
    if tok:
        return tok
    env_p = WORKSPACE / ".env"
    if env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("WORKER_API_TOKEN="):
                return ln.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def probe_duration(p: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(p)],
        text=True,
        timeout=20,
    ).strip()
    return float(out or 0.0)


def escape_drawtext(s: str) -> str:
    return (
        str(s or "")
        .replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\u2019")
        .replace("%", "\\%")
        .replace("\n", " ")
    )


def format_ts(sec: float) -> str:
    s = max(0, int(sec))
    return f"{s // 60:02d}:{s % 60:02d}"


def phase_narration():
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    todo = []
    for sc in PART6_SCENES:
        wav = AUDIO_DIR / f"s{sc['n']:02d}_narr.wav"
        if not wav.exists() or wav.stat().st_size < 4000:
            todo.append({"n": sc["n"], "text": sc["narration"], "out": str(wav)})

    if todo:
        print(f"[Narration] Generating {len(todo)} Kokoro bm_george WAV beats...", flush=True)
        man_p = AUDIO_DIR / "_kokoro_part6.json"
        man_p.write_text(json.dumps({"voice": "bm_george", "speed": 0.93, "items": todo}))
        py_code = f"""
import json, sys, soundfile as sf
sys.path.insert(0, {str(WORKSPACE / 'local_engines')!r})
try:
    from kokoro_tts import clean_text
except Exception:
    clean_text = lambda s: s
from kokoro_onnx import Kokoro
cfg = json.load(open({str(man_p)!r}))
k = Kokoro({str(KOKORO_DIR / 'kokoro-v1.0.onnx')!r}, {str(KOKORO_DIR / 'voices-v1.0.bin')!r})
for it in cfg["items"]:
    samples, sr = k.create(clean_text(it["text"]), voice=cfg["voice"], speed=float(cfg["speed"]), lang="en-gb")
    sf.write(it["out"], samples, sr)
    print(f"  [TTS] Scene {{it['n']:02d}} -> {{len(samples)/sr:.2f}}s", flush=True)
"""
        subprocess.run([str(KOKORO_PY), "-c", py_code], check=True)
        man_p.unlink(missing_ok=True)
    else:
        print("[Narration] All 24 Kokoro bm_george WAV beats already cached.", flush=True)

    # Generate 3 reusable 45s procedural foley/score beds (100% original IP, zero GPU)
    for preset in ("battle_wind", "valinor_harp", "rain_hearth"):
        bed = AUDIO_DIR / f"bed_{preset}.wav"
        if not bed.exists() or bed.stat().st_size < 50_000:
            subprocess.run(
                [
                    str(KOKORO_PY),
                    str(WORKSPACE / "scripts/cinema_audio_master.py"),
                    "--preset", preset,
                    "--duration", "48",
                    "--out", str(bed),
                ],
                check=True,
            )

    # Report durations
    tot = 0.0
    for sc in PART6_SCENES:
        d = probe_duration(AUDIO_DIR / f"s{sc['n']:02d}_narr.wav")
        tot += d + 1.4
    print(f"[Narration] Total 24-scene narrated runtime: {tot/60:.2f} min ({tot:.1f}s)", flush=True)


def build_scene_1080p(sc: dict, quarantine: set[str], font_arg: str) -> dict:
    n = sc["n"]
    narr_wav = AUDIO_DIR / f"s{n:02d}_narr.wav"
    narr_dur = probe_duration(narr_wav)
    # Scene duration gives generous 0.45s lead-in and 0.95s breathing room after speech
    scene_dur = round(narr_dur + 1.40, 2)

    out_vis = SCENES_DIR / f"scene_{n:02d}_vis.mp4"
    out_narr = SCENES_DIR / f"scene_{n:02d}_narr.wav"
    out_bed = SCENES_DIR / f"scene_{n:02d}_bed.wav"

    # Gather the 6 MLX clips belonging to this scene
    clip_paths = sorted(CLIPS_DIR.glob(f"p6_s{n:02d}_sh*.mp4"))
    if len(clip_paths) != 6:
        raise RuntimeError(f"Scene {n:02d} expected 6 clips, found {len(clip_paths)}")

    # Pad narration WAV cleanly to exact scene_dur (48kHz stereo)
    if not out_narr.exists() or out_narr.stat().st_size < 20_000:
        subprocess.run(
            [
                FFMPEG, "-y", "-v", "error",
                "-i", str(narr_wav),
                "-af", f"aresample=48000,aformat=channel_layouts=stereo,adelay=450|450,apad=whole_dur={scene_dur}",
                "-t", f"{scene_dur:.2f}",
                "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
                str(out_narr),
            ],
            check=True,
        )

    # Slice mood-matched procedural orchestral/foley bed to exact scene_dur with smooth fades
    if not out_bed.exists() or out_bed.stat().st_size < 20_000:
        bed_src = AUDIO_DIR / f"bed_{sc['foley']}.wav"
        fade_out_st = max(0.5, scene_dur - 1.2)
        subprocess.run(
            [
                FFMPEG, "-y", "-v", "error",
                "-stream_loop", "-1", "-i", str(bed_src),
                "-t", f"{scene_dur:.2f}",
                "-af", f"afade=t=in:st=0:d=1.0,afade=t=out:st={fade_out_st:.2f}:d=1.2",
                "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
                str(out_bed),
            ],
            check=True,
        )

    # Build 1080p scene visual track (100% -an silent video, gentle speed-fit + crossfades)
    if not out_vis.exists() or out_vis.stat().st_size < 100_000:
        # Target duration per shot slot (accounting for 5 x 0.35s crossfades between 6 clips)
        xf = 0.35
        slot_dur = round((scene_dur + 5 * xf) / 6.0, 3)

        sub_clips = []
        for idx, cp in enumerate(clip_paths):
            sub_out = SCENES_DIR / f"_tmp_s{n:02d}_c{idx+1}.mp4"
            raw_dur = max(1.0, probe_duration(cp))
            if cp.name in quarantine:
                # Extract cleanest frame (at 10% where keyframe anchor is sharpest) & animate smooth Ken Burns
                anchor_png = SCENES_DIR / f"_tmp_s{n:02d}_c{idx+1}_anchor.png"
                subprocess.run(
                    [FFMPEG, "-y", "-v", "error", "-ss", "0.15", "-i", str(cp), "-vframes", "1", str(anchor_png)],
                    check=True,
                )
                frames = max(24, int(round(slot_dur * 24)))
                kb = (
                    f"zoompan=z='min(zoom+0.0005,1.10)':d={frames}:"
                    f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720:fps=24,"
                    f"scale=1920:1080:flags=lanczos,format=yuv420p"
                )
                subprocess.run(
                    [
                        FFMPEG, "-y", "-v", "error", "-i", str(anchor_png),
                        "-vf", kb, "-an", "-t", f"{slot_dur:.3f}",
                        "-c:v", "libx264", "-preset", "superfast", "-crf", "18", "-pix_fmt", "yuv420p",
                        str(sub_out),
                    ],
                    check=True,
                )
                anchor_png.unlink(missing_ok=True)
            else:
                # Gentle cinematic speed fit (max 1.45x stretch so motion stays silky; if still short, soft Ken Burns tail via tpad+zoom)
                ratio = min(1.45, max(0.85, slot_dur / raw_dur))
                eff_dur = raw_dur * ratio
                pad_tail = max(0.0, slot_dur - eff_dur)
                tpad = f",tpad=stop_mode=clone:stop_duration={pad_tail + 0.15:.3f}" if pad_tail > 0.02 else ""
                vf = (
                    f"setpts={ratio:.4f}*PTS,"
                    f"scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase,"
                    f"crop=1920:1080,fps=24{tpad},format=yuv420p"
                )
                subprocess.run(
                    [
                        FFMPEG, "-y", "-v", "error", "-i", str(cp),
                        "-vf", vf, "-an", "-t", f"{slot_dur:.3f}",
                        "-c:v", "libx264", "-preset", "superfast", "-crf", "18", "-pix_fmt", "yuv420p",
                        str(sub_out),
                    ],
                    check=True,
                )
            sub_clips.append(sub_out)

        # Chain 6 clips with smooth 0.35s cinematic dissolves + subtle vignette + elegant act/scene lower-third
        inputs = []
        for sc_p in sub_clips:
            inputs.extend(["-i", str(sc_p)])

        f_parts = []
        cur = "[0:v]"
        for i in range(1, 6):
            offset = round(i * (slot_dur - xf), 3)
            nxt = f"[x{i}]" if i < 5 else "[xall]"
            f_parts.append(f"{cur}[{i}:v]xfade=transition=fade:duration={xf}:offset={offset:.3f}{nxt}")
            cur = nxt

        # Subtle lower-third chapter/scene title banner (first 4.2s)
        banner_txt = f"{sc['act']}  ·  {sc['title']}" if sc.get("act") else f"SCENE {n}  ·  {sc['title']}"
        overlay = (
            f"[xall]vignette=PI/5.5,"
            f"drawbox=x=0:y=928:w=1920:h=86:color=black@0.54:enable='between(t,0.4,4.6)':t=fill,"
            f"drawtext={font_arg}text='{escape_drawtext(banner_txt).upper()}':fontcolor=0xE2BE78:"
            f"fontsize=30:x=(w-text_w)/2:y=956:enable='between(t,0.4,4.6)'"
        )
        if n == 1:
            overlay += ",fade=t=in:st=0:d=1.2"
        if n == 24:
            overlay += f",fade=t=out:st={max(0.5, scene_dur - 2.2):.2f}:d=2.2"
        overlay += "[vout]"
        f_parts.append(overlay)

        subprocess.run(
            [
                FFMPEG, "-y", "-v", "error",
                *inputs,
                "-filter_complex", ";".join(f_parts),
                "-map", "[vout]", "-an", "-t", f"{scene_dur:.2f}",
                "-c:v", "libx264", "-preset", "superfast", "-crf", "19", "-pix_fmt", "yuv420p",
                str(out_vis),
            ],
            check=True,
        )
        for sc_p in sub_clips:
            sc_p.unlink(missing_ok=True)

    return {"n": n, "dur": scene_dur, "vis": str(out_vis), "narr": str(out_narr), "bed": str(out_bed)}


def phase_assemble():
    SCENES_DIR.mkdir(parents=True, exist_ok=True)
    quarantine_file = QA_DIR / "quarantine.json"
    quarantine = set(json.loads(quarantine_file.read_text())) if quarantine_file.exists() else set()
    print(f"[Assemble] Quarantined clips ({len(quarantine)}): {sorted(quarantine)}", flush=True)

    font_cand = next(
        (p for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf") if os.path.exists(p)),
        "",
    )
    font_arg = f"fontfile='{font_cand.replace(':', chr(92)+':')}':" if font_cand else ""

    scene_meta = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        futs = {ex.submit(build_scene_1080p, sc, quarantine, font_arg): sc["n"] for sc in PART6_SCENES}
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            scene_meta[res["n"]] = res
            done += 1
            print(f"  [Scene {res['n']:02d}/24] 1080p ready ({res['dur']:.1f}s) [{done}/24]", flush=True)

    ordered = [scene_meta[i] for i in range(1, 25)]
    vis_list = OUT_ROOT / "_vis_concat.txt"
    narr_list = OUT_ROOT / "_narr_concat.txt"
    bed_list = OUT_ROOT / "_bed_concat.txt"
    vis_list.write_text("\n".join(f"file '{x['vis']}'" for x in ordered))
    narr_list.write_text("\n".join(f"file '{x['narr']}'" for x in ordered))
    bed_list.write_text("\n".join(f"file '{x['bed']}'" for x in ordered))

    silent_mp4 = OUT_ROOT / "_part6_video_silent.mp4"
    track1_wav = OUT_ROOT / "track1_narration.wav"
    track2_wav = OUT_ROOT / "track2_score_foley.wav"
    final_mp4 = OUT_ROOT / "part6_turin_turambar_1080p_master.mp4"

    print("[Assemble] Concatenating 24 scenes into silent 1080p master...", flush=True)
    subprocess.run([FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(vis_list), "-c", "copy", str(silent_mp4)], check=True)

    print("[Assemble] Mastering Track 1 (Single-Voice bm_george Studio Vocal Chain -> -15 LUFS)...", flush=True)
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(narr_list),
            "-af", "highpass=f=70,equalizer=f=130:t=q:w=1.2:g=2.2,equalizer=f=5500:t=q:w=1.5:g=-1.8,acompressor=threshold=-20dB:ratio=2.3:attack=10:release=120,loudnorm=I=-15:TP=-1.5:LRA=9",
            "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(track1_wav),
        ],
        check=True,
    )

    print("[Assemble] Mastering Track 2 (Studio Orchestral Score & Foley Bed -> -28 LUFS)...", flush=True)
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(bed_list),
            "-af", "highpass=f=45,lowpass=f=3600,loudnorm=I=-28:TP=-6:LRA=11",
            "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(track2_wav),
        ],
        check=True,
    )

    print("[Assemble] Muxing Single-Track Broadcast Master (-14 LUFS sidechain-ducked)...", flush=True)
    fc = (
        "[1:a]asplit=2[vo_mix][vo_key];"
        "[2:a][vo_key]sidechaincompress=threshold=0.018:ratio=5.5:attack=20:release=380:makeup=1,volume=0.48[bed_duck];"
        "[vo_mix][bed_duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.2:LRA=9,alimiter=limit=0.94[master_a]"
    )
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error",
            "-i", str(silent_mp4), "-i", str(track1_wav), "-i", str(track2_wav),
            "-filter_complex", fc,
            "-map", "0:v:0", "-map", "[master_a]",
            "-c:v", "copy",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
            "-metadata:s:a:0", "title=Broadcast Master (Single-Voice Narration + Score)",
            "-disposition:a:0", "default",
            "-movflags", "+faststart",
            str(final_mp4),
        ],
        check=True,
    )
    silent_mp4.unlink(missing_ok=True)

    # Compute exact scene start timestamps for chapters & Shorts extraction
    chapters = []
    scene_starts = {}
    cursor = 0.0
    for sc, meta in zip(PART6_SCENES, ordered):
        scene_starts[sc["n"]] = round(cursor, 2)
        chapters.append(f"{format_ts(cursor)} {sc['title']}")
        cursor += meta["dur"]

    meta_json = {
        "episodeNumber": 6,
        "episodeId": EP6_ID,
        "slug": "part6_turin_turambar",
        "title": "The Children of Húrin: The Tragedy of Túrin Turambar | The Silmarillion Illustrated (Part VI)",
        "runtimeSec": round(cursor, 2),
        "runtimeMin": round(cursor / 60.0, 2),
        "sceneStarts": scene_starts,
        "chapters": chapters,
        "masterMp4": str(final_mp4),
        "description": "\n".join([
            "Part VI of The Silmarillion Illustrated tells the darkest tragedy of the First Age: the Doom of Húrin, the black meteoric sword Gurthang, the fall of Nargothrond, and Túrin Turambar's battle against Glaurung, Father of Dragons.",
            "",
            "🗺️ Explore the Interactive Tolkien Universe, Timeline & 26 Books: https://chroniclesofarda.com",
            "🗣️ Free 8-Language Elvish Academy (Quenya, Sindarin, Khuzdul): https://chroniclesofarda.com/languages",
            "🎁 Free 17-Page Art Book + Monthly Collector Giveaway: https://chroniclesofarda.com/giveaway",
            "🛡️ Official Arda Merch Store (15% OFF with code ARDA15): https://shop.chroniclesofarda.com",
            "",
            "CHAPTERS:",
            *chapters,
        ]),
        "tags": [
            "The Children of Hurin", "Turin Turambar", "The Silmarillion", "Tolkien Lore",
            "Glaurung", "Morgoth", "First Age", "Gurthang", "Nargothrond", "Beleg Strongbow",
            "Chronicles of Arda", "Silmarillion Illustrated", "Lord of the Rings Lore",
        ],
        "debateQuestion": "Who bears the greatest blame for the tragedy of Túrin Turambar — Morgoth's unbreakable curse, Glaurung's deception, or Túrin's own pride?",
    }
    (OUT_ROOT / "youtube_metadata.json").write_text(json.dumps(meta_json, indent=2))
    print(f"✅ ASSEMBLED PART VI MASTER: {final_mp4} ({cursor/60:.2f} min)", flush=True)


def generate_thumbnail(src_clip: Path, ts: float, out_jpg: Path, top_line: str, bottom_line: str, badge: str):
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

    raw = subprocess.check_output(
        [
            FFMPEG, "-v", "error", "-ss", f"{ts:.2f}", "-i", str(src_clip),
            "-vframes", "1", "-vf", "scale=1280:720:flags=lanczos:force_original_aspect_ratio=increase,crop=1280:720",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
        ],
        timeout=20,
    )
    img = Image.frombytes("RGB", (1280, 720), raw)
    img = ImageEnhance.Contrast(img).enhance(1.16)
    img = ImageEnhance.Color(img).enhance(1.12)
    img = ImageEnhance.Sharpness(img).enhance(1.18)

    # Rich dark bottom/left gradient for high-CTR mobile legibility (separate overlays prevent seam overlap)
    grad_bot = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    gdb = ImageDraw.Draw(grad_bot)
    for y in range(320, 720):
        alpha = int(225 * ((y - 320) / 400.0) ** 1.35)
        gdb.line([(0, y), (1280, y)], fill=(8, 6, 10, alpha))
    grad_left = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    gdl = ImageDraw.Draw(grad_left)
    for x in range(0, 620):
        alpha = int(115 * (1.0 - x / 620.0) ** 1.4)
        gdl.line([(x, 0), (x, 720)], fill=(8, 6, 10, alpha))
    img = Image.alpha_composite(img.convert("RGBA"), grad_bot)
    img = Image.alpha_composite(img, grad_left).convert("RGB")
    draw = ImageDraw.Draw(img)

    font_bold = next(
        (p for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf") if os.path.exists(p)),
        None,
    )
    f_big = ImageFont.truetype(font_bold, 88) if font_bold else ImageFont.load_default()
    f_sub = ImageFont.truetype(font_bold, 70) if font_bold else ImageFont.load_default()
    f_badge = ImageFont.truetype(font_bold, 28) if font_bold else ImageFont.load_default()

    # Gold Part VI badge top-left with dynamic width measurement
    bx0, by0, bx1, by1 = draw.textbbox((62, 46), badge, font=f_badge)
    draw.rounded_rectangle([42, 36, bx1 + 22, max(86, by1 + 12)], radius=8, fill=(22, 16, 10), outline=(228, 184, 96), width=2)
    draw.text((62, 46), badge, font=f_badge, fill=(246, 214, 134))

    def stroke_text(pos, txt, font, fill):
        x, y = pos
        for dx, dy in ((-4, 0), (4, 0), (0, -4), (0, 4), (-3, -3), (3, 3), (-3, 3), (3, -3), (0, 7)):
            draw.text((x + dx, y + dy), txt, font=font, fill=(0, 0, 0))
        draw.text((x, y), txt, font=font, fill=fill)

    stroke_text((48, 498), top_line, f_big, (255, 245, 224))
    stroke_text((48, 594), bottom_line, f_sub, (245, 192, 82))

    # Subtle gold cinema frame border
    draw.rectangle([10, 10, 1269, 709], outline=(212, 168, 86), width=3)
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_jpg, quality=94)


def phase_deliverables():
    SHORTS_DIR.mkdir(parents=True, exist_ok=True)
    THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)

    meta = json.loads((OUT_ROOT / "youtube_metadata.json").read_text())
    master_mp4 = Path(meta["masterMp4"])
    starts = {int(k): float(v) for k, v in meta["sceneStarts"].items()}

    # 1. Final Broadcast QA Probe + LUFS + 4-frame contact sheet + 3 audio samples
    pr = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration,size,bit_rate:stream=codec_type,codec_name,width,height,sample_rate,channels",
        "-of", "json", str(master_mp4),
    ], text=True))
    v_s = [s for s in pr["streams"] if s["codec_type"] == "video"]
    a_s = [s for s in pr["streams"] if s["codec_type"] == "audio"]
    dur = float(pr["format"]["duration"])
    size_mb = float(pr["format"]["size"]) / (1024 * 1024)
    assert len(v_s) == 1 and v_s[0]["width"] == 1920 and v_s[0]["height"] == 1080, f"Video QA fail: {v_s}"
    assert len(a_s) == 1, f"Audio track count MUST be 1 (got {len(a_s)})"

    eb = subprocess.run(
        [FFMPEG, "-v", "info", "-t", "120", "-i", str(master_mp4), "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, timeout=60,
    )
    lufs_m = re.findall(r"I:\s*(-?\d+\.\d+)\s*LUFS", eb.stderr)
    tp_m = re.findall(r"Peak:\s*(-?\d+\.\d+)\s*dBFS", eb.stderr)
    lufs = float(lufs_m[-1]) if lufs_m else None
    peak = float(tp_m[-1]) if tp_m else None

    # 4-frame contact sheet across final master
    tmp_f = []
    for idx, frac in enumerate((0.05, 0.35, 0.65, 0.92)):
        fp = QA_DIR / f"_master_f{idx}.jpg"
        subprocess.run([FFMPEG, "-y", "-v", "error", "-ss", f"{dur*frac:.1f}", "-i", str(master_mp4), "-vframes", "1", "-vf", "scale=480:270", str(fp)], check=True)
        tmp_f.append(fp)
    master_strip = QA_DIR / "part6_master_contact_sheet.jpg"
    subprocess.run([FFMPEG, "-y", "-v", "error", "-i", str(tmp_f[0]), "-i", str(tmp_f[1]), "-i", str(tmp_f[2]), "-i", str(tmp_f[3]), "-filter_complex", "hstack=inputs=4", str(master_strip)], check=True)
    for fp in tmp_f:
        fp.unlink(missing_ok=True)

    # 3 audio spot-check MP3s (opening, mid-film, dragon climax) for ear verification
    for tag, ts in (("open", 8.0), ("mid", dur * 0.48), ("climax", starts.get(22, dur * 0.85))):
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-ss", f"{ts:.1f}", "-t", "18", "-i", str(master_mp4), "-map", "0:a:0", "-c:a", "libmp3lame", "-b:a", "128k", str(QA_DIR / f"part6_audio_check_{tag}.mp3")],
            check=True,
        )

    # 2. Extract 3 High-Retention 9:16 Vertical Shorts (1080x1920, ~48s, -14 LUFS)
    short_specs = [
        ("part6_short_01_curse_of_morgoth.mp4", starts[1], 48.0, "Morgoth's Curse Upon Húrin's Children #Shorts"),
        ("part6_short_02_spell_of_glaurung.mp4", starts[16], 48.0, "The Spell of Glaurung at Nargothrond #Shorts"),
        ("part6_short_03_slaying_of_glaurung.mp4", starts[22], 48.0, "Túrin Slays Glaurung With the Black Sword #Shorts"),
    ]
    shorts_out = []
    for fname, st, sdur, stitle in short_specs:
        out_s = SHORTS_DIR / fname
        subprocess.run(
            [
                FFMPEG, "-y", "-v", "error",
                "-ss", f"{st:.2f}", "-t", f"{sdur:.2f}", "-i", str(master_mp4),
                "-map", "0:v:0", "-map", "0:a:0",
                "-vf", "scale=-2:1920,crop=1080:1920:(iw-1080)/2:0,vignette=PI/6",
                "-af", f"loudnorm=I=-14:TP=-1.5:LRA=9,afade=t=in:st=0:d=0.4,afade=t=out:st={sdur-1.5:.2f}:d=1.5",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
                "-movflags", "+faststart",
                str(out_s),
            ],
            check=True,
        )
        shorts_out.append({"file": str(out_s), "title": stitle, "sizeMB": round(out_s.stat().st_size / (1024 * 1024), 2)})
        print(f"  [Short 9:16] {fname} ({shorts_out[-1]['sizeMB']} MB)", flush=True)

    # 3. Generate 2 High-CTR 1280x720 Thumbnails (A/B test pair)
    thumb_a = THUMBS_DIR / "part6_thumb_A_slayer_of_glaurung.jpg"
    thumb_b = THUMBS_DIR / "part6_thumb_B_curse_of_morgoth.jpg"
    generate_thumbnail(CLIPS_DIR / "p6_s22_sh130.mp4", 1.8, thumb_a, "THE BLACK SWORD", "SLAYS GLAURUNG", "SILMARILLION · PART VI")
    generate_thumbnail(CLIPS_DIR / "p6_s16_sh092.mp4", 1.8, thumb_b, "THE CURSED SON", "OF HÚRIN", "THE CHILDREN OF HÚRIN")

    qa_summary = {
        "masterFile": master_mp4.name,
        "resolution": f"{v_s[0]['width']}x{v_s[0]['height']}",
        "durationMin": round(dur / 60.0, 2),
        "sizeMB": round(size_mb, 1),
        "audioTracks": len(a_s),
        "opening120sLUFS": lufs,
        "opening120sPeakDBFS": peak,
        "shorts": shorts_out,
        "thumbnails": [str(thumb_a), str(thumb_b)],
        "contactSheet": str(master_strip),
        "subtitlesSrt": str(generate_part6_srt(meta)),
    }
    (OUT_ROOT / "qa_summary.json").write_text(json.dumps(qa_summary, indent=2))
    print(f"✅ DELIVERABLES READY: {json.dumps(qa_summary, indent=2)}", flush=True)


def _fmt_srt_ts(sec: float) -> str:
    ms = int(round((sec % 1) * 1000))
    if ms >= 1000:
        sec += 1
        ms = 0
    s = max(0, int(sec))
    return f"{s // 3600:02d}:{(s % 3600) // 60:02d}:{s % 60:02d},{ms:03d}"


def generate_part6_srt(meta: dict | None = None) -> Path:
    meta = meta or json.loads((OUT_ROOT / "youtube_metadata.json").read_text())
    starts = {int(k): float(v) for k, v in meta.get("sceneStarts", {}).items()}
    total_dur = float(meta.get("runtimeSec") or 728.0)
    lines = []
    idx = 1
    for i, sc in enumerate(PART6_SCENES):
        n = sc["n"]
        sc_start = starts.get(n, i * 30.0)
        sc_end = starts.get(PART6_SCENES[i + 1]["n"], total_dur) if i + 1 < len(PART6_SCENES) else total_dur
        talk_start = sc_start + 0.45
        usable = max(2.0, (sc_end - 0.8) - talk_start)
        words = re.sub(r"\s+", " ", sc["narration"]).strip().split(" ")
        chunks = []
        cur = []
        for w in words:
            cur.append(w)
            if len(" ".join(cur)) >= 52 and (w.endswith((".", "!", "?", ";", ",")) or len(" ".join(cur)) >= 68):
                chunks.append(" ".join(cur))
                cur = []
        if cur:
            chunks.append(" ".join(cur))
        tot_chars = sum(len(c) for c in chunks) or 1
        cur_t = talk_start
        for c in chunks:
            cdur = usable * (len(c) / tot_chars)
            mid = len(c) // 2
            sp = c.rfind(" ", 0, mid + 8) if len(c) > 42 else -1
            if sp > 10:
                c_fmt = c[:sp].strip() + "\n" + c[sp + 1:].strip()
            else:
                c_fmt = c
            lines.append(f"{idx}\n{_fmt_srt_ts(cur_t)} --> {_fmt_srt_ts(cur_t + max(0.8, cdur - 0.05))}\n{c_fmt}\n")
            idx += 1
            cur_t += cdur
    srt_path = OUT_ROOT / "subtitles_en.srt"
    srt_path.write_text("\n".join(lines), encoding="utf-8")
    return srt_path


def upload_r2_multipart(token: str, local_path: Path, r2_key: str, title: str, content_type: str, chunk_mb: int = 40):
    size = local_path.stat().st_size
    if size <= 45 * 1024 * 1024:
        q = urllib.parse.urlencode({"key": r2_key, "projectId": PROJ_ID, "title": title[:160]})
        req = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/upload?{q}",
            data=local_path.read_bytes(),
            headers={"Authorization": f"Bearer {token}", "Content-Type": content_type, "User-Agent": UA},
            method="PUT",
        )
        with urllib.request.urlopen(req, timeout=180) as r:
            r.read()
        print(f"  [R2 PUT] {r2_key} ({size/(1024*1024):.1f} MB)", flush=True)
        return

    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/multipart/create",
        data=json.dumps({"key": r2_key, "contentType": content_type}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        upload_id = json.loads(r.read().decode("utf-8"))["uploadId"]

    chunk_bytes = chunk_mb * 1024 * 1024
    total_parts = (size + chunk_bytes - 1) // chunk_bytes
    parts = []
    with local_path.open("rb") as f:
        for pn in range(1, total_parts + 1):
            chunk = f.read(chunk_bytes)
            if not chunk:
                break
            q = urllib.parse.urlencode({"key": r2_key, "uploadId": upload_id, "partNumber": str(pn)})
            for attempt in range(3):
                try:
                    preq = urllib.request.Request(
                        f"{CLOUD_URL}/api/r2/multipart/part?{q}",
                        data=chunk,
                        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/octet-stream", "User-Agent": UA},
                        method="PUT",
                    )
                    with urllib.request.urlopen(preq, timeout=180) as pr:
                        pres = json.loads(pr.read().decode("utf-8"))
                    parts.append({"partNumber": pres["partNumber"], "etag": pres["etag"]})
                    break
                except Exception:
                    if attempt == 2:
                        raise
            print(f"  [R2 Multipart] {local_path.name}: part {pn}/{total_parts}", flush=True)

    creq = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/multipart/complete",
        data=json.dumps({
            "key": r2_key,
            "uploadId": upload_id,
            "parts": parts,
            "contentType": content_type,
            "title": title[:160],
            "projectId": PROJ_ID,
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(creq, timeout=60) as r:
        res = json.loads(r.read().decode("utf-8"))
    if not res.get("ok"):
        raise RuntimeError(f"R2 multipart complete failed: {res}")
    print(f"  [R2 COMPLETE] {r2_key} ({size/(1024*1024):.1f} MB)", flush=True)


def phase_sync():
    token = load_token()
    if not token:
        raise RuntimeError("WORKER_API_TOKEN missing")
    meta = json.loads((OUT_ROOT / "youtube_metadata.json").read_text())
    master_mp4 = Path(meta["masterMp4"])
    srt_p = generate_part6_srt(meta)

    # 1. Upload Part VI Master, 3x 9:16 Shorts, 2x High-CTR Thumbnails, .SRT captions, and metadata JSON to Cloud Studio R2
    uploads = [
        (master_mp4, f"projects/{PROJ_ID}/youtube_release/part6/{master_mp4.name}", "Part VI — Túrin Turambar (1080p Broadcast Master)", "video/mp4"),
        (OUT_ROOT / "youtube_metadata.json", f"projects/{PROJ_ID}/youtube_release/part6/youtube_metadata.json", "Part VI — YouTube Metadata & Chapters", "application/json"),
        (srt_p, f"projects/{PROJ_ID}/youtube_release/part6/subtitles_en.srt", "Part VI — Synchronized English Subtitles (.srt)", "text/plain"),
    ]
    for s in sorted(SHORTS_DIR.glob("*.mp4")):
        uploads.append((s, f"projects/{PROJ_ID}/youtube_release/part6/shorts/{s.name}", f"Part VI Short — {s.stem.replace('_', ' ')}", "video/mp4"))
    for t in sorted(THUMBS_DIR.glob("*.jpg")):
        uploads.append((t, f"projects/{PROJ_ID}/youtube_release/part6/thumbnails/{t.name}", f"Part VI Thumbnail — {t.stem.replace('_', ' ')}", "image/jpeg"))

    for lp, r2k, title, ctype in uploads:
        upload_r2_multipart(token, lp, r2k, title, ctype)

    # 2. Mark Episode 6 & all 144 Episode 6 shots as 'ready' in Local PostgreSQL so Local & Cloud Matrix match!
    man = json.loads((WORKSPACE / "data/projects" / PROJ_ID / "_part6_cloud_queue_manifest.json").read_text())
    sql_lines = [
        f"UPDATE episodes SET status = 'ready' WHERE id = '{EP6_ID}';",
    ]
    for sk, info in man.get("vidJobs", {}).items():
        sid = info.get("shotId")
        if sid:
            rel_vid = f"exports/part6_turin_turambar/clips/{sk}.mp4"
            sql_lines.append(
                f"UPDATE shots SET status = 'ready', video_path = '{rel_vid}' WHERE id = '{sid}';"
            )
    sql_path = OUT_ROOT / "_sync_ep6.sql"
    sql_path.write_text("\n".join(sql_lines))
    db_url = os.environ.get("DATABASE_URL", "postgresql://movietime:movietime@127.0.0.1:5432/movietime")
    try:
        subprocess.run(["psql", db_url, "-q", "-f", str(sql_path)], check=True)
    except Exception:
        subprocess.run(["docker", "exec", "-i", "movietime-postgres", "psql", "-U", "movietime", "-d", "movietime", "-q"], input=sql_path.read_text(), text=True, check=True)
    sql_path.unlink(missing_ok=True)

    # 3. Copy Part VI master into data/projects/<PROJ_ID>/youtube_release/ so standard Local Studio & sync daemon see it too
    rel_dir = WORKSPACE / "data/projects" / PROJ_ID / "youtube_release"
    rel_dir.mkdir(parents=True, exist_ok=True)
    link_target = rel_dir / master_mp4.name
    if link_target.is_symlink() or link_target.exists():
        link_target.unlink()
    os.symlink(master_mp4, link_target)

    # 4. Run full sync_studio_to_cloud.py pass so Cloud Studio D1 Series Production Matrix shows 144/144 Part VI Ready!
    env = dict(os.environ)
    env["WORKER_API_TOKEN"] = token
    subprocess.run([sys.executable, str(WORKSPACE / "scripts/sync_studio_to_cloud.py"), "--batch", "15"], env=env, check=True)
    print("✅ PART VI 100% SYNCED TO CLOUD STUDIO R2 & D1!", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", choices=["narration", "assemble", "deliverables", "sync", "all"], default="all")
    args = ap.parse_args()
    if args.phase in ("narration", "all"):
        phase_narration()
    if args.phase in ("assemble", "all"):
        phase_assemble()
    if args.phase in ("deliverables", "all"):
        phase_deliverables()
    if args.phase in ("sync", "all"):
        phase_sync()


if __name__ == "__main__":
    main()
