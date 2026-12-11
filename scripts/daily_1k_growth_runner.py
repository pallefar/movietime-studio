#!/usr/bin/env python3
"""
Chronicles of Arda — Sprint 1 Daily Automated Growth Runner (Pre-Feb 1 YPP Blitz)
Publishes per daily YouTube API quota cycle:
  - 1 Mainstream LOTR Bridge or Deep-Dive Documentary (with viral thumbnail + .srt captions + pinned debate comment)
  - 2 Serialized / Global Viral Shorts (EN, plus ES/PT international Shorts!)
And prints the live Road-to-1,000-Subscribers & 4,000-Watch-Hour Scorecard.
"""
import json
import sys
from pathlib import Path
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from ecosystem_links import (  # noqa: E402
    GIVEAWAY_URL,
    LANGUAGES_URL,
    LONG_FORM_FOOTER,
    SHOP_URL,
    SHORTS_FOOTER,
)

PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
REL = ROOT / "data/projects" / PROJ_ID / "youtube_release"
R1K = REL / "road_to_1k_subs"
EXPLAINERS = REL / "explainers"
THUMBS_W2 = REL / "viral_thumbnails_wave2"
GLOBAL_SHORTS = REL / "global_shorts_kit"
ELVISH_SHORTS = REL / "viral_templates_elvish_shorts"
SLEEP_5HR = REL / "sleep_marathon_5hr"
STATE_F = R1K / "published_1k_wave.json"
state = json.loads(STATE_F.read_text()) if STATE_F.exists() else {}

creds = Credentials.from_authorized_user_file(str(ROOT / "youtube_token.json"))
yt = build("youtube", "v3", credentials=creds)

SUB_CTA = LONG_FORM_FOOTER
SHORT_CTA = SHORTS_FOOTER


def build_pinned_debate(question: str) -> str:
    return (
        f"⚔️ DEBATE IN THE COMMENTS: {question}\n\n"
        f"🎁 1,000-SUBSCRIBER MERCH GIVEAWAY (Free Worldwide Entry — Win Hoodies & Starlight Jewelry + Instant FREE 17-Page Art Book):\n"
        f"👉 {GIVEAWAY_URL}\n\n"
        f"🗣️ Learn real Quenya, Sindarin, Khuzdul & Black Speech free: {LANGUAGES_URL}\n"
        f"🛍️ Official Merch Store: {SHOP_URL}"
    )


# Unified queue: Wave 1 + Wave 2 Mainstream Bridges + Flagship Galadriel Documentary
LONG_FORM_QUEUE = [
    (
        "bridge1_gandalf",
        R1K / "Bridge1_GandalfSecretOrigin_1080p.mp4",
        R1K / "Bridge1_thumb.jpg",
        None,
        "Where Did Gandalf Actually Come From? (The Secret Origin of Olórin)",
        "Gandalf is older than the Sun and Moon. Discover his true origin as the angelic Maia Olórin in Valinor before he ever sailed to Middle-earth.\n\n▶️ WATCH PART 1A (AINULINDALË & VALAQUENTA): https://youtu.be/tN6g2emuL1U"
        + SUB_CTA
        + "#Gandalf #LordOfTheRings #TheSilmarillion #TolkienLore #Olorin",
        ["Gandalf", "Olorin", "Lord of the Rings", "The Silmarillion", "Tolkien lore", "Maiar", "Valinor"],
        "Did you know Gandalf was an immortal angelic spirit in Valinor long before the Third Age? Who is your favorite Maia?",
    ),
    (
        "bridge4_gandalf_one_ring",
        EXPLAINERS / "bridge4_gandalf_one_ring.mp4",
        THUMBS_W2 / "bridge4_gandalf_ring_A.jpg",
        EXPLAINERS / "bridge4_gandalf_one_ring.srt",
        "What If Gandalf Had Claimed the One Ring? (Tolkien's Terrifying Answer in Letter #246)",
        "Almost every Lord of the Rings fan thinks Gandalf with the One Ring would just become another fiery tyrant like Sauron. In Letter #246 (1963), J.R.R. Tolkien revealed the truth — Ring-Lord Gandalf would have been FAR WORSE than Sauron.\n\n▶️ WATCH PART 1A (AINULINDALË & VALAQUENTA): https://youtu.be/tN6g2emuL1U"
        + SUB_CTA
        + "#Gandalf #OneRing #LordOfTheRings #TolkienLetter246 #TheSilmarillion #TolkienLore",
        ["Gandalf", "One Ring", "Tolkien Letter 246", "Lord of the Rings", "Sauron", "Tolkien Lore", "The Silmarillion"],
        "Would you rather live under Sauron's open iron empire, or under Ring-Lord Gandalf's 'righteous' total control?",
    ),
    (
        "bridge2_galadriel",
        R1K / "Bridge2_Galadriel8000Years_1080p.mp4",
        R1K / "Bridge2_thumb.jpg",
        None,
        "Why Galadriel Was Already 8,000 Years Old in Lord of the Rings",
        "Before the Sun or Moon existed, Galadriel walked beneath the Two Trees of Valinor, refused Fëanor three times, and crossed the Grinding Ice into Middle-earth.\n\n▶️ WATCH PART 3A (FLIGHT OF THE NOLDOR): https://youtu.be/J90DeyDUs5Q"
        + SUB_CTA
        + "#Galadriel #LordOfTheRings #TheSilmarillion #TolkienLore #Feanor",
        ["Galadriel", "Lord of the Rings", "The Silmarillion", "Feanor", "Two Trees", "Tolkien lore"],
        "Was Galadriel right to refuse Fëanor three times — and what did her gift of three hairs to Gimli mean to you?",
    ),
    (
        "bridge3_balrog",
        R1K / "Bridge3_BalrogFallenAngel_1080p.mp4",
        R1K / "Bridge3_thumb.jpg",
        None,
        "Why the Balrog in Moria Was Actually a Fallen Angel (Silmarillion Lore)",
        "Durin's Bane wasn't a mindless monster — Balrogs were Valaraukar, angelic Maiar of fire corrupted by Morgoth before the dawn of time.\n\n▶️ WATCH PART 3C (FËANOR VS THE BALROGS): https://youtu.be/ofrKNpKxs6M"
        + SUB_CTA
        + "#Balrog #LordOfTheRings #TheSilmarillion #TolkienLore #Gandalf #Morgoth",
        ["Balrog", "Durin's Bane", "Gandalf", "Lord of the Rings", "The Silmarillion", "Morgoth", "Gothmog"],
        "Do Balrogs have literal wings or metaphorical shadow-wings? Settle the oldest Tolkien debate in the comments!",
    ),
    (
        "bridge5_tom_bombadil",
        EXPLAINERS / "bridge5_tom_bombadil.mp4",
        THUMBS_W2 / "bridge5_bombadil_A.jpg",
        EXPLAINERS / "bridge5_tom_bombadil.srt",
        "Who Is Tom Bombadil Really? Every Clue Hidden in Tolkien's Letters",
        "Gandalf is terrified to touch the One Ring. Galadriel trembles before it. Yet Tom Bombadil puts it on, laughs, and makes it vanish. Discover Tolkien's real clues in Letters #144 and #153.\n\n▶️ WATCH PART 1A (AINULINDALË & VALAQUENTA): https://youtu.be/tN6g2emuL1U"
        + SUB_CTA
        + "#TomBombadil #LordOfTheRings #TolkienLetters #OneRing #TheSilmarillion #TolkienLore",
        ["Tom Bombadil", "Lord of the Rings", "Tolkien Letters", "One Ring", "The Silmarillion", "Tolkien Lore"],
        "What is YOUR theory on Tom Bombadil: the Music of the Ainur incarnate, an unfallen Maia, or the spirit of Arda itself?",
    ),
    (
        "bridge6_new_shadow_sequel",
        EXPLAINERS / "bridge6_new_shadow_sequel.mp4",
        THUMBS_W2 / "bridge6_new_shadow_A.jpg",
        EXPLAINERS / "bridge6_new_shadow_sequel.srt",
        "The Dark Sequel to Lord of the Rings Tolkien Was Too Afraid to Finish (The New Shadow)",
        "105 years after Sauron's fall, J.R.R. Tolkien began a direct sequel to The Lord of the Rings called The New Shadow — filled with Gondor youth cults and a conspiracy called the Dark Tree. After 13 pages he stopped forever.\n\n▶️ WATCH PART 3C (RETURN OF THE NOLDOR): https://youtu.be/ofrKNpKxs6M"
        + SUB_CTA
        + "#TheNewShadow #LordOfTheRings #TolkienLore #FourthAge #Gondor #Aragorn",
        ["The New Shadow", "Lord of the Rings Sequel", "Fourth Age", "Tolkien Lore", "Gondor", "Aragorn"],
        "Are you glad Tolkien abandoned The New Shadow, or do you wish he had finished the dark Fourth Age sequel?",
    ),
    (
        "doc1_galadriel_complete_history",
        EXPLAINERS / "doc1_galadriel_complete_history.mp4",
        THUMBS_W2 / "doc1_galadriel_A.jpg",
        EXPLAINERS / "doc1_galadriel_complete_history.srt",
        "The Complete Untold History of Galadriel: From Valinor to the Third Age (Lore Documentary)",
        "From walking beneath the Two Trees of Valinor and defying Fëanor three times to crossing the Helcaraxë, studying under Melian in Doriath, seeing through Sauron's disguise, and passing the final Ring test — Galadriel's full 8,300-year chronicle.\n\n▶️ WATCH PART 3A (FLIGHT OF THE NOLDOR): https://youtu.be/J90DeyDUs5Q"
        + SUB_CTA
        + "#Galadriel #GaladrielExplained #LordOfTheRings #TheSilmarillion #TolkienDocumentary #Valinor",
        ["Galadriel", "Galadriel Explained", "Lord of the Rings", "The Silmarillion", "Tolkien Documentary", "Feanor", "Valinor"],
        "Was Galadriel's greatest triumph refusing Fëanor in Valinor, or refusing Frodo's Ring 8,000 years later?",
    ),
    (
        "sleep_marathon_5hr_first_age_rain_harp",
        SLEEP_5HR / "The_Silmarillion_5_Hour_First_Age_Sleep_Marathon_Rain_and_Harp_1080p.mp4",
        SLEEP_5HR / "sleep_marathon_5hr_thumb.jpg",
        None,
        "5 Hours of The Silmarillion Lore to Fall Asleep To | Soft Beleriand Rain, Hearth & Valinor Harp",
        "Drift into deep sleep or quiet study with 5 uninterrupted hours of J.R.R. Tolkien's First Age chronicles — mastered softly at -16 LUFS with sidechain-ducked Beleriand rain, crackling hearth, and Valinor harp.\n\n▶️ WATCH PART 1A (FULL ANIMATION): https://youtu.be/tN6g2emuL1U"
        + SUB_CTA
        + "#TheSilmarillion #TolkienSleep #LordOfTheRings #TolkienLore #SleepStory #RainSounds",
        ["The Silmarillion sleep", "Tolkien lore to fall asleep to", "Lord of the Rings sleep story", "Middle earth rain", "Chronicles of Arda"],
        "Which chapter of The Silmarillion helped you drift off — or kept you wide awake listening?",
    ),
]

SHORTS_QUEUE = [
    ("day01", R1K / "Day01_MusicOfCreation.mp4", "tN6g2emuL1U", "en-GB", "The Entire Silmarillion in 60s — Day 1: How God Sang the Universe #Shorts #Tolkien"),
    ("day02", R1K / "Day02_MelkorRebellion.mp4", "tN6g2emuL1U", "en-GB", "The Entire Silmarillion in 60s — Day 2: Before Sauron, Melkor Rebelled #Shorts #Tolkien"),
    ("day03", R1K / "Day03_TwoLampsFall.mp4", "H4-16R375VQ", "en-GB", "The Entire Silmarillion in 60s — Day 3: The Fall of the Two Lamps #Shorts #Tolkien"),
    ("day04", R1K / "Day04_TwoTreesAndDwarves.mp4", "H4-16R375VQ", "en-GB", "The Entire Silmarillion in 60s — Day 4: The Two Trees & Forbidden Dwarves #Shorts #Tolkien"),
    ("day05", R1K / "Day05_FeanorAndSilmarils.mp4", "NFRji8Hzvq4", "en-GB", "The Entire Silmarillion in 60s — Day 5: Greater Than the One Ring #Shorts #Tolkien"),
    ("en_short01_gandalf_ring", GLOBAL_SHORTS / "en/en_short01_gandalf_ring.mp4", "miHy96FETiU", "en-GB", "Why Gandalf With the One Ring Would Be WORSE Than Sauron #Shorts #LordOfTheRings"),
    ("en_short02_galadriel_3_hairs", GLOBAL_SHORTS / "en/en_short02_galadriel_3_hairs.mp4", "J90DeyDUs5Q", "en-GB", "Why Galadriel Gave Gimli 3 Hairs (And Refused Fëanor) #Shorts #Tolkien"),
    ("en_short03_balrog_fallen_angel", GLOBAL_SHORTS / "en/en_short03_balrog_fallen_angel.mp4", "ofrKNpKxs6M", "en-GB", "The Balrog in Moria Wasn't a Monster — It Was Gandalf's Fallen Brother #Shorts #LOTR"),
    ("en_short04_tom_bombadil_ring", GLOBAL_SHORTS / "en/en_short04_tom_bombadil_ring.mp4", "tN6g2emuL1U", "en-GB", "Why the One Ring Had ZERO Power Over Tom Bombadil #Shorts #LordOfTheRings"),
    ("en_short05_new_shadow_sequel", GLOBAL_SHORTS / "en/en_short05_new_shadow_sequel.mp4", "ofrKNpKxs6M", "en-GB", "The Dark Sequel to Lord of the Rings Tolkien Was Too Scared to Finish #Shorts #LOTR"),
    ("es_short01_gandalf_ring", GLOBAL_SHORTS / "es/es_short01_gandalf_ring.mp4", "miHy96FETiU", "es", "Por qué Gandalf con el Anillo Único sería PEOR que Sauron #Shorts #ElSeñorDeLosAnillos"),
    ("pt_short01_gandalf_ring", GLOBAL_SHORTS / "pt/pt_short01_gandalf_ring.mp4", "miHy96FETiU", "pt-BR", "Por que Gandalf com o Um Anel seria PIOR que Sauron #Shorts #OSenhorDosAneis"),
    ("es_short02_galadriel_3_hairs", GLOBAL_SHORTS / "es/es_short02_galadriel_3_hairs.mp4", "J90DeyDUs5Q", "es", "Por qué Galadriel dio 3 cabellos a Gimli y se los negó a Fëanor #Shorts #Tolkien"),
    ("pt_short02_galadriel_3_hairs", GLOBAL_SHORTS / "pt/pt_short02_galadriel_3_hairs.mp4", "J90DeyDUs5Q", "pt-BR", "Por que Galadriel deu 3 fios de cabelo a Gimli e negou a Fëanor #Shorts #Tolkien"),
    ("es_short03_balrog_fallen_angel", GLOBAL_SHORTS / "es/es_short03_balrog_fallen_angel.mp4", "ofrKNpKxs6M", "es", "El Balrog de Moria NO era un monstruo — era un ángel caído #Shorts #ElSeñorDeLosAnillos"),
    ("pt_short03_balrog_fallen_angel", GLOBAL_SHORTS / "pt/pt_short03_balrog_fallen_angel.mp4", "ofrKNpKxs6M", "pt-BR", "O Balrog de Moria NÃO era um monstro — era um anjo caído #Shorts #OSenhorDosAneis"),
    ("elvish01_elen_sila_quenya", ELVISH_SHORTS / "elvish01_elen_sila_quenya.mp4", "tN6g2emuL1U", "en-GB", "What 'Elen Síla Lúmenn' Omentielvo' ACTUALLY Means in Real Elvish #Shorts #Tolkien"),
    ("elvish02_aure_entuluva_hurin", ELVISH_SHORTS / "elvish02_aure_entuluva_hurin.mp4", "ofrKNpKxs6M", "en-GB", "The Most Badass Elvish Battle Cry Tolkien Ever Wrote: 'Aurë Entuluva!' #Shorts #LOTR"),
    ("elvish03_elbereth_gilthoniel", ELVISH_SHORTS / "elvish03_elbereth_gilthoniel.mp4", "tN6g2emuL1U", "en-GB", "Why the Nazgûl Literally Fled From These 3 Elvish Words #Shorts #LordOfTheRings"),
    ("elvish04_baruk_khazad_dwarvish", ELVISH_SHORTS / "elvish04_baruk_khazad_dwarvish.mp4", "H4-16R375VQ", "en-GB", "The Secret Dwarvish War Cry No Outsider Was Allowed to Learn #Shorts #LOTR"),
    ("elvish05_mellon_moria_riddle", ELVISH_SHORTS / "elvish05_mellon_moria_riddle.mp4", "S6q94Q2rZ2s", "en-GB", "Why 'Mellon' Wasn't Even a Password — The Sindarin Secret of Moria #Shorts #LOTR"),
]


def post_top_comment(video_id: str, text: str):
    try:
        yt.commentThreads().insert(
            part="snippet",
            body={"snippet": {"videoId": video_id, "topLevelComment": {"snippet": {"textOriginal": text}}}},
        ).execute()
        print(f"  -> Posted debate + giveaway comment on {video_id}", flush=True)
    except Exception as e:
        print(f"  -> Comment skipped ({e})", flush=True)


def upload_srt(video_id: str, srt_path: Path, lang: str = "en"):
    if not srt_path or not srt_path.exists():
        return
    try:
        yt.captions().insert(
            part="snippet",
            body={"snippet": {"videoId": video_id, "language": lang, "name": "English (Crisp)", "isDraft": False}},
            media_body=MediaFileUpload(str(srt_path), mimetype="application/octet-stream"),
        ).execute()
        print(f"  -> Uploaded crisp 2-line .srt captions to {video_id}", flush=True)
    except Exception as e:
        print(f"  -> Caption upload skipped ({e})", flush=True)


def main():
    max_long = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    max_shorts = int(sys.argv[2]) if len(sys.argv) > 2 else 2

    ch = yt.channels().list(part="statistics", mine=True).execute()["items"][0]["statistics"]
    print(
        f"=== SPRINT 1 SCORECARD: {ch.get('subscriberCount','0')} / 1,000 SUBS | {ch.get('viewCount','0')} VIEWS | {ch.get('videoCount','0')} VIDEOS ===",
        flush=True,
    )

    sent_long = 0
    from video_preupload_qa_gate import check_before_upload, record_draft_url

    for key, mp4_p, thumb_p, srt_p, title, desc, tags, debate_q in LONG_FORM_QUEUE:
        if sent_long >= max_long:
            break
        if key in state or not mp4_p.exists():
            continue
        gate = check_before_upload(mp4_p, title=title, platform="youtube")
        if gate["recommendedPrivacy"] == "block":
            print(f"BLOCKED BY PRE-UPLOAD QA GATE [{key}] ({gate['reviewStatus']}): {gate['issues']}", flush=True)
            continue
        privacy = gate["recommendedPrivacy"]  # 'public' ONLY if approved; 'unlisted' review draft otherwise!
        resp = yt.videos().insert(
            part="snippet,status",
            body={
                "snippet": {
                    "title": title[:100],
                    "description": desc,
                    "tags": tags,
                    "categoryId": "24",
                    "defaultLanguage": "en-GB",
                    "defaultAudioLanguage": "en-GB",
                },
                "status": {"privacyStatus": privacy, "embeddable": True, "selfDeclaredMadeForKids": False},
            },
            media_body=MediaFileUpload(str(mp4_p), mimetype="video/mp4", resumable=True),
        ).execute()
        vid = resp["id"]
        state[key] = {"videoId": vid, "privacy": privacy, "reviewStatus": gate["reviewStatus"]}
        STATE_F.write_text(json.dumps(state, indent=2))
        if privacy != "public":
            record_draft_url(mp4_p, f"https://youtu.be/{vid}")
            print(f"STAGED FOR HUMAN REVIEW (UNLISTED) [{key}]: https://youtu.be/{vid} | QA filmstrip: {gate['filmstripPath']}", flush=True)
        else:
            print(f"PUBLISHED LONG-FORM (APPROVED) [{key}]: https://youtu.be/{vid}", flush=True)
        if thumb_p and thumb_p.exists():
            yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb_p), mimetype="image/jpeg")).execute()
            print(f"  -> Applied viral thumbnail: {thumb_p.name}", flush=True)
        if srt_p and srt_p.exists():
            upload_srt(vid, srt_p, "en")
        if privacy == "public":
            post_top_comment(vid, build_pinned_debate(debate_q))
        sent_long += 1

    sent_shorts = 0
    for key, mp4_p, target_vid, lang, title in SHORTS_QUEUE:
        if sent_shorts >= max_shorts:
            break
        if key in state or not mp4_p.exists():
            continue
        gate = check_before_upload(mp4_p, title=title, platform="youtube")
        if gate["recommendedPrivacy"] == "block":
            print(f"BLOCKED BY PRE-UPLOAD QA GATE [{key}] ({gate['reviewStatus']}): {gate['issues']}", flush=True)
            continue
        privacy = gate["recommendedPrivacy"]  # 'public' ONLY if approved; 'unlisted' review draft otherwise!
        desc = (
            f"▶️ WATCH THE FULL ILLUSTRATED FILM: https://youtu.be/{target_vid}"
            + SHORT_CTA
            + "\n#Shorts #TheSilmarillion #Tolkien #LordOfTheRings #TolkienLore"
        )
        resp = yt.videos().insert(
            part="snippet,status",
            body={
                "snippet": {
                    "title": title[:100],
                    "description": desc,
                    "tags": ["Shorts", "The Silmarillion", "Tolkien", "Lord of the Rings", "TolkienLore"],
                    "categoryId": "24",
                    "defaultLanguage": lang,
                    "defaultAudioLanguage": lang,
                },
                "status": {"privacyStatus": privacy, "embeddable": True, "selfDeclaredMadeForKids": False},
            },
            media_body=MediaFileUpload(str(mp4_p), mimetype="video/mp4", resumable=True),
        ).execute()
        vid = resp["id"]
        state[key] = {"videoId": vid, "target": target_vid, "lang": lang, "privacy": privacy, "reviewStatus": gate["reviewStatus"]}
        STATE_F.write_text(json.dumps(state, indent=2))
        if privacy != "public":
            record_draft_url(mp4_p, f"https://youtube.com/shorts/{vid}")
            print(f"STAGED SHORT FOR REVIEW (UNLISTED) [{key}] ({lang}): https://youtube.com/shorts/{vid} | QA filmstrip: {gate['filmstripPath']}", flush=True)
        else:
            print(f"PUBLISHED SHORT (APPROVED) [{key}] ({lang}): https://youtube.com/shorts/{vid} (Related -> {target_vid})", flush=True)
        sent_shorts += 1

    # Auto-sync newly published YouTube URLs & repurpose top Shorts across TikTok, IG, X, FB, Pinterest & Bluesky!
    try:
        import subprocess as _sp
        _sp.run([sys.executable, str(ROOT / "scripts/sync_ecosystem_to_cloud.py")], check=False, timeout=90)
        _sp.run([sys.executable, str(ROOT / "scripts/social_repurpose_engine.py"), "--limit", "30"], check=False, timeout=240)
        _sp.run([sys.executable, str(ROOT / "scripts/youtube_shorts_crosspost.py"), "--post-bluesky", "2", "--comment-yt", "20"], check=False, timeout=240)
    except Exception:
        pass


if __name__ == "__main__":
    main()
