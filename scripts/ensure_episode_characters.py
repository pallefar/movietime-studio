#!/usr/bin/env python3
"""
Chronicles of Arda — Automated Episode Character Evolution & Reference Portrait Pipeline
Runs cleanly on BOTH Windows RTX 3090 and Apple Silicon Mac M5 Max (and Cloud VM orchestrator).

Before each Part renders (e.g., Part V on Windows RTX 3090, Part VI on Apple M5 Max), this script:
1. Audits all characters appearing in the episode (Postgres characters/scenes/shots + Tolkien canon cast).
2. Detects:
   (a) Newly introduced characters missing a verified reference portrait, AND
   (b) Returning characters whose age, armor, injuries, or disguise evolve in that Part
       (e.g., One-Handed Beren, Lúthien in Angband disguise, Túrin Mormegil in Black Armor + Dragon-helm).
3. Enqueues versioned `character_portrait` jobs into `collection: "part{N}_evolution"`
   (NEVER overwriting locked `series_canon` originals!), using the episode's assigned GPU
   (`nvidia_cuda` for Part V, `apple_mlx_mps` with `Tongyi-MAI/Z-Image-Turbo` for Part VI).
4. Saves an audit manifest and prints `CHARACTER_EVOLUTION_RESULT:{...}` for Companion & Studio UI.
"""
import argparse
import json
import os
import re
import subprocess
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


def slugify_ascii(text: str) -> str:
    norm = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "_", norm.lower()).strip("_")

WORKSPACE = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-Character-Evolution/2.10.25"

HOUSE_STYLE = (
    "Epic dark mythic cinema portrait photography, 65mm anamorphic film lens, dramatic natural chiaroscuro lighting, "
    "authentic First Age forged metalwork and hand-woven textiles, sharp lifelike facial features, atmospheric bokeh backdrop, "
    "no modern clothes, no glass sash windows, no text, no captions, no watermarks, no frame borders"
)

# Curated Part-by-Part new characters & visual evolution arcs (preserves locked series_canon originals!)
PART_CHARACTER_ARCS: dict[int, list[dict[str, str]]] = {
    5: [
        {
            "slug": "beren_erchamion_part5_ranger",
            "name": "Beren Erchamion (Part V — Outlaw of Dorthonion)",
            "kind": "returning_evolved",
            "reason": "Part V co-lead: weathered lone ranger carrying the Ring of Barahir before Angband",
            "prompt": (
                "Heroic waist-up portrait of Beren Erchamion, rugged dark-haired mortal ranger of Dorthonion "
                "with storm-grey eyes and weathered stubble, worn forest-green wool cloak over scarred leather jerkin, "
                "silver twin-serpent Ring of Barahir gleaming on his hand, misty starlit pines of Doriath behind him"
            ),
        },
        {
            "slug": "beren_erchamion_one_handed",
            "name": "Beren Erchamion (Part V Finale — Erchamion One-Handed)",
            "kind": "returning_evolved",
            "reason": "Appearance changes after Carcharoth bites off his right hand at the Gates of Angband",
            "prompt": (
                "Dramatic portrait of Beren Erchamion after escaping Angband, battle-worn face streaked with ash and starlight, "
                "tattered dark green cloak wrapped around his injured right forearm, fierce unbroken grey eyes, "
                "glowing pale silver dawn over snowy Beleriand peaks behind him"
            ),
        },
        {
            "slug": "luthien_tinuviel_doriath",
            "name": "Lúthien Tinúviel (Part V — Nightingale of Doriath)",
            "kind": "new_part_lead",
            "reason": "Part V lead: immortal Elven maiden of Doriath in star-embroidered midnight blue silk",
            "prompt": (
                "Luminous portrait of Lúthien Tinúviel, fairest Elven maiden of the First Age, long flowing raven-black hair, "
                "radiant grey eyes, midnight-blue silk gown embroidered with golden stars and silver hemlocks, "
                "moonlit beech forest of Neldoreth glowing softly behind her"
            ),
        },
        {
            "slug": "luthien_tinuviel_angband_disguise",
            "name": "Lúthien Tinúviel (Part V — Shadow-Cloak of Angband)",
            "kind": "returning_evolved",
            "reason": "Appearance changes when entering Morgoth's Iron Hell in dark woven shadow-cloak",
            "prompt": (
                "Moody cinematic portrait of Lúthien Tinúviel in a sweeping hooded cloak of living midnight shadow and dark silk, "
                "raven hair cascading beneath the hood, luminous eyes glowing softly with Maia enchantment, "
                "volcanic red-lit obsidian vaults of Angband in deep background"
            ),
        },
        {
            "slug": "huan_hound_of_valinor",
            "name": "Huan, Hound of Valinor",
            "kind": "new_character",
            "reason": "New Part V character: giant noble silver-white wolfhound of Oromë",
            "prompt": (
                "Majestic portrait of Huan the Great Hound of Valinor, colossal noble wolfhound with gleaming silver-white "
                "and pale grey coat, ancient wise amber eyes radiating quiet Valinor light, standing alert on moss-covered "
                "First Age forest stone beneath towering silver trees"
            ),
        },
        {
            "slug": "carcharoth_red_maw",
            "name": "Carcharoth, Red Maw of Angband",
            "kind": "new_character",
            "reason": "New Part V antagonist: monstrous fire-eyed wolf of Morgoth",
            "prompt": (
                "Terrifying mythic portrait of Carcharoth the Red Maw, colossal obsidian-furred dire wolf of Angband, "
                "blazing furnace-red eyes, jaws faintly glowing with searing white-gold Silmaril fire within, "
                "iron-spiked mist and volcanic ash swirling around him"
            ),
        },
        {
            "slug": "finrod_felagund_part5_quest",
            "name": "Finrod Felagund (Part V — King of Nargothrond)",
            "kind": "returning_evolved",
            "reason": "Part V oath-keeper in travelling disguise & Nargothrond golden cloak before Tol-in-Gaurhoth",
            "prompt": (
                "Noble portrait of Finrod Felagund, golden-haired Elven King of Nargothrond, wise compassionate grey eyes, "
                "deep forest-green and gold velvet travelling tunic over fine silver chainmail, warm torchlit stone pillars behind him"
            ),
        },
        {
            "slug": "sauron_tol_in_gaurhoth",
            "name": "Sauron (Part V — Lord of Tol-in-Gaurhoth)",
            "kind": "returning_evolved",
            "reason": "Appearance evolves from fair Aulë robes to dark werewolf-sorcerer armor of Tol-in-Gaurhoth",
            "prompt": (
                "Sinister regal portrait of Sauron as Lord of Tol-in-Gaurhoth, tall pale-featured Maia sorcerer in blackened "
                "iron-and-burnished-gold war robes, jagged dark iron circlet, fierce slit-gold eyes, moonlit fortress tower and wolf mist behind him"
            ),
        },
    ],
    6: [
        {
            "slug": "turin_turambar_youth_doriath",
            "name": "Túrin Turambar (Part VI Act I — Foster-Son of Doriath)",
            "kind": "new_part_lead",
            "reason": "Part VI opening age state: young dark-haired son of Húrin raised in Menegroth",
            "prompt": (
                "Painterly portrait of young Túrin son of Húrin in Doriath, slender dark-haired youth of noble mortal bearing "
                "with intense dark grey eyes, silver-grey Elven wool tunic with bronze Dor-lómin clasp, carved stone halls of Menegroth behind him"
            ),
        },
        {
            "slug": "turin_turambar_mormegil_black_sword",
            "name": "Túrin Turambar (Part VI Act II-III — Mormegil, The Black Sword)",
            "kind": "returning_evolved",
            "reason": "Major Part VI evolution: battle-hardened warrior wearing blackened armor, Dragon-helm, and Gurthang",
            "prompt": (
                "Iconic tragic hero portrait of Túrin Turambar as Mormegil the Black Sword of Nargothrond, "
                "gaunt fierce dark-haired warrior with haunted grey eyes, blackened Noldorin plate armor and weather-beaten dark cloak, "
                "gilded Dragon-helm of Dor-lómin resting beside him, black-bladed iron sword Gurthang across his shoulder, stormy twilight sky"
            ),
        },
        {
            "slug": "morwen_eledhwen",
            "name": "Morwen Eledhwen (Lady of Dor-lómin)",
            "kind": "new_character",
            "reason": "New Part VI lead character: proud mother of Túrin & Nienor",
            "prompt": (
                "Dignified somber portrait of Morwen Eledhwen, tall proud dark-haired noblewoman of Dor-lómin "
                "with silver streaks at her temples and resolute dark grey eyes, weathered charcoal wool cloak fastened with an ancient silver brooch, "
                "snow-dusted northern mountain ridges behind her"
            ),
        },
        {
            "slug": "nienor_niniel",
            "name": "Nienor Níniel",
            "kind": "new_character",
            "reason": "New Part VI co-lead character: golden-haired sister of Túrin under Glaurung's shadow",
            "prompt": (
                "Poignant classical portrait of Nienor Níniel, fair golden-haired young woman of the House of Hador "
                "with luminous blue-grey eyes full of quiet sorrow and grace, soft moss-grey woodland cloak over ivory linen gown, "
                "mist-draped forest of Brethil behind her"
            ),
        },
        {
            "slug": "beleg_strongbow_warden",
            "name": "Beleg Cúthalion (Strongbow of Doriath)",
            "kind": "returning_evolved",
            "reason": "Part VI co-lead: winter-scarred marchwarden searching for Túrin with Belthronding & Anglachel",
            "prompt": (
                "Heroic portrait of Beleg Strongbow, tall battle-tested Sindarin Elf archer with long silver-brown hair, "
                "moss-green and ash-grey ranger cloak over supple leather mail, great black yew bow Belthronding slung at his back, "
                "autumn mist of the northern marches behind him"
            ),
        },
        {
            "slug": "glaurung_father_of_dragons",
            "name": "Glaurung (Part VI — Full-Grown Father of Dragons)",
            "kind": "returning_evolved",
            "reason": "Glaurung reaches full terrifying maturity in Part VI at Nargothrond & Cabed-en-Aras",
            "prompt": (
                "Colossal mythic portrait of Glaurung Father of Dragons, immense wingless First Age fire-drake armored in "
                "scorched bronze-gold iron-hard scales, hypnotic molten-amber serpent eyes radiating dread enchantment, "
                "smoking ruined stone bridge of Nargothrond and sulfurous mist behind him"
            ),
        },
        {
            "slug": "mim_petty_dwarf",
            "name": "Mîm the Petty-dwarf (Lord of Amon Rûdh)",
            "kind": "new_character",
            "reason": "New Part VI character: embittered Petty-dwarf of the Bald Hill",
            "prompt": (
                "Characterful oil portrait of Mîm the Petty-dwarf, weathered hunched dwarven elder with long forked grey-brown beard, "
                "deep-set shrewd suspicious eyes beneath a patched russet-brown hood, carrying a hammered iron cavern lantern "
                "in the rocky red-heather caves of Amon Rûdh"
            ),
        },
        {
            "slug": "finduilas_nargothrond",
            "name": "Finduilas of Nargothrond",
            "kind": "new_character",
            "reason": "New Part VI character: Elven princess of Nargothrond loved by Gwindor and drawn to Mormegil",
            "prompt": (
                "Tragic noble portrait of Finduilas of Nargothrond, graceful Noldorin Elven princess with gleaming golden hair "
                "and sorrowful clear eyes, emerald-and-silver embroidered silk gown with slender silver circlet, "
                "carved underground halls of Nargothrond lit by golden lamps behind her"
            ),
        },
    ],
    7: [
        {
            "slug": "tuor_son_of_huor_gondolin",
            "name": "Tuor of the House of Hador (Envoy of Ulmo)",
            "kind": "new_part_lead",
            "reason": "Part VII hero: mortal messenger wrapped in Ulmo's swan-wing grey cloak entering Gondolin",
            "prompt": (
                "Heroic cinematic portrait of Tuor of Gondolin, tall golden-haired mortal warrior with storm-blue eyes "
                "wearing silver-scaled Gondolin mail beneath a wind-swept grey cloak clasp of Ulmo's swan wings, "
                "gleaming white stone arches of the Hidden City behind him"
            ),
        },
        {
            "slug": "idril_celebrindal_gondolin",
            "name": "Idril Celebrindal (Princess of Gondolin)",
            "kind": "new_part_lead",
            "reason": "Part VII co-lead: Silver-foot Elf-princess escaping the Fall of Gondolin",
            "prompt": (
                "Regal First Age Elven portrait of Idril Celebrindal, radiant golden hair with slender silver-filigree crown, "
                "calm determined grey eyes, ivory and mithril-threaded travelling tunic, glowing white towers of Gondolin at dusk behind her"
            ),
        },
        {
            "slug": "earendil_halfelven_vingilot",
            "name": "Eärendil the Mariner (Bearer of the Morning Star)",
            "kind": "new_character",
            "reason": "Part VII finale: Silmaril upon brow aboard Vingilot during the War of Wrath",
            "prompt": (
                "Luminous mythic portrait of Eärendil the Mariner, noble silver-armored Half-Elven hero with an intense star-bright "
                "Silmaril circlet burning softly upon his brow, dark tempestuous sea-mist behind him"
            ),
        },
        {
            "slug": "dior_eluchil_doriath",
            "name": "King Dior Eluchíl (Heir of Thingol & Beren)",
            "kind": "new_character",
            "reason": "Part VII Ruin of Doriath: son of Beren and Lúthien wearing the Nauglamír with the Silmaril",
            "prompt": (
                "Regal tragic portrait of King Dior Eluchíl of Doriath, handsome dark-haired Half-Elven king with grey-starlight eyes "
                "wearing emerald-and-silver Sindarin robes and the gleaming golden Nauglamír necklace set with a radiant Silmaril, "
                "carved silver stone arches of Menegroth behind him"
            ),
        },
        {
            "slug": "ecthelion_fountain_gondolin",
            "name": "Ecthelion of the Fountain (Lord of Gondolin)",
            "kind": "new_character",
            "reason": "Part VII Fall of Gondolin: silver-helmed guardian who slays Gothmog at the King's Fountain",
            "prompt": (
                "Heroic cinematic portrait of Ecthelion of the Fountain, tall dark-haired Noldorin Elf lord in gleaming silver-and-diamond "
                "fluted armor with tall silver-spiked helm and long bright sword, glowing marble fountain square of Gondolin in firelight behind him"
            ),
        },
        {
            "slug": "glorfindel_golden_flower",
            "name": "Glorfindel of Gondolin (Lord of the Golden Flower)",
            "kind": "new_character",
            "reason": "Part VII Fall of Gondolin: golden-haired champion defending Cirith Thoronath against the Balrog",
            "prompt": (
                "Radiant heroic portrait of Glorfindel of Gondolin, tall golden-haired Noldorin Elf warrior in burnished gold-and-ivory "
                "plate armor embossed with golden sun-flowers, wind-swept snowy mountain pass of Cirith Thoronath glowing behind him"
            ),
        },
        {
            "slug": "ancalagon_the_black_dragon",
            "name": "Ancalagon the Black (Greatest of the Winged Dragons)",
            "kind": "new_character",
            "reason": "Part VII War of Wrath climax: colossal winged black dragon emerging from Thangorodrim",
            "prompt": (
                "Apocalyptic mythic portrait of Ancalagon the Black, colossal winged First Age obsidian-scaled dragon blotting out storm clouds, "
                "molten crimson-orange fire glowing between jagged black horns and jaws, volcanic spires of Thangorodrim shattered beneath lightning"
            ),
        },
        {
            "slug": "maeglin_betrayer_gondolin",
            "name": "Maeglin (Lord of the House of the Mole)",
            "kind": "returning_evolved",
            "reason": "Part VII Fall of Gondolin: dark-haired Elf lord corrupted by Morgoth's interrogation",
            "prompt": (
                "Brooding shadowed portrait of Maeglin of Gondolin, sharp-featured pale dark-haired Noldorin Elf lord in black-enameled "
                "armor trimmed with pale silver, haunted bitter dark eyes, smoky iron shadows of Angband and white spires behind him"
            ),
        },
        {
            "slug": "voronwe_steadfast_mariner",
            "name": "Voronwë the Steadfast (Guide to Gondolin)",
            "kind": "new_character",
            "reason": "Part VII hero: sea-weathered Gondolin Elf mariner who guides Tuor through the Seven Gates",
            "prompt": (
                "Resolute cinematic portrait of Voronwë the Steadfast, weathered sea-cloak Noldorin Elf mariner with windblown dark-gold hair "
                "and storm-grey eyes, salt-stained blue-grey tunic and silver Gondolin clasp, misty western cliffs of Nevrast behind him"
            ),
        },
        {
            "slug": "eonwe_herald_of_manwe",
            "name": "Eönwë (Banner-bearer & Herald of Manwë)",
            "kind": "new_character",
            "reason": "Part VII War of Wrath: mightiest in arms of the Maiar leading the Host of the Valar",
            "prompt": (
                "Radiant angelic warrior portrait of Eönwë Herald of Manwë, luminous white-gold armored Maia commander with wind-swept pale gold hair "
                "and blazing azure eyes, towering white-and-gold standards of Valinor gleaming under thunderclouds behind him"
            ),
        },
        {
            "slug": "maglor_last_son_of_feanor",
            "name": "Maglor, Son of Fëanor (The Wandering Singer)",
            "kind": "returning_evolved",
            "reason": "Part VII finale: grief-stricken scarred survivor of Fëanor's Oath wandering the shores",
            "prompt": (
                "Tragic oil portrait of Maglor Son of Fëanor, tall sorrowful dark-haired Noldorin Elf lord with burn-scarred hand "
                "and haunted silver-grey eyes in tattered crimson-and-ash cloak, storm-swept twilight ocean waves breaking behind him"
            ),
        },
    ],
    8: [
        {
            "slug": "sauron_annatar_numenor",
            "name": "Sauron (Captive Counselor of Númenor)",
            "kind": "returning_evolved",
            "reason": "Part VIII deception arc: darkly alluring golden counselor corrupting Armenelos",
            "prompt": (
                "Chilling regal portrait of Sauron in Númenor, tall sharp-featured immortal deceiver wearing obsidian and burnished "
                "gold priest-counselor robes, hypnotic amber gaze, smoldering crimson firelight of the Temple of Melkor behind him"
            ),
        },
        {
            "slug": "ar_pharazon_the_golden",
            "name": "Ar-Pharazôn the Golden (Last King of Númenor)",
            "kind": "new_character",
            "reason": "Part VIII antagonist: prideful Númenórean emperor crowned in red gold",
            "prompt": (
                "Imposing royal portrait of Ar-Pharazôn the Golden, tall grey-streaked bearded emperor in gilded bronze-and-obsidian "
                "scale armor beneath an iron-gold winged crown, marble harbor columns of Armenelos behind him"
            ),
        },
        {
            "slug": "elendil_the_tall_faithful",
            "name": "Elendil the Tall (Lord of the Faithful)",
            "kind": "new_character",
            "reason": "Part VIII faithful survivor escaping the Downfall with the Nine Ships",
            "prompt": (
                "Noble weathered portrait of Elendil the Tall, stern compassionate sea-lord of Andúnië in silver-starred slate "
                "cloak and iron brigandine, storm-tossed ocean horizon behind him"
            ),
        },
        {
            "slug": "tar_miriel_numenor",
            "name": "Queen Tar-Míriel of Númenor",
            "kind": "new_character",
            "reason": "Part VIII tragic queen ascending the Meneltarma as the great wave rises",
            "prompt": (
                "Poignant royal portrait of Queen Tar-Míriel of Númenor, dignified dark-haired Númenórean queen in pearl-white "
                "and sea-blue silk gown with silver star-diadem, stormy dusk sky and marble steps of Armenelos behind her"
            ),
        },
        {
            "slug": "isildur_andunie_white_tree",
            "name": "Isildur of Andúnië (Savior of Nimloth's Fruit)",
            "kind": "new_character",
            "reason": "Part VIII Faithful hero sneaking into the King's Court to rescue a fruit of the White Tree",
            "prompt": (
                "Dramatic nocturnal portrait of young Isildur of Númenor, dark-haired resolute prince in hooded midnight-blue cloak "
                "cradling a luminous silver-white fruit of Nimloth, moonlit white blossoms and marble courtyard shadows behind him"
            ),
        },
        {
            "slug": "amandil_lord_of_andunie",
            "name": "Amandil, Last Lord of Andúnië",
            "kind": "new_character",
            "reason": "Part VIII Faithful elder sailing west alone to plead with the Valar",
            "prompt": (
                "Dignified solemn portrait of Amandil Lord of Andúnië, noble silver-bearded Númenórean elder in dark sea-blue velvet cloak "
                "and silver star brooch, misty sunset horizon of the Western Sea behind him"
            ),
        },
        {
            "slug": "anarion_prince_of_gondor",
            "name": "Anárion, Son of Elendil",
            "kind": "new_character",
            "reason": "Part VIII & IX co-founder of Gondor and defender of Minas Anor",
            "prompt": (
                "Heroic cinematic portrait of Anárion son of Elendil, stalwart dark-haired Númenórean warrior prince in gleaming steel "
                "and white-tree surcoat with silver sea-wing helm tucked under arm, towering white river walls of Osgiliath behind him"
            ),
        },
    ],
    9: [
        {
            "slug": "celebrimbor_eregion_smith",
            "name": "Celebrimbor (Master Smith of Eregion)",
            "kind": "new_character",
            "reason": "Part IX forger of the Three Elven Rings",
            "prompt": (
                "Intense craftsman portrait of Celebrimbor, noble silver-haired Noldorin Elven lord in crimson leather "
                "smithing apron over dark velvet tunic, warm Mithril-forge sparks glowing behind him"
            ),
        },
        {
            "slug": "elrond_halfelven_rivendell",
            "name": "Elrond Half-elven (Herald of Gil-galad)",
            "kind": "returning_evolved",
            "reason": "Part IX Last Alliance commander and founder of Imladris",
            "prompt": (
                "Dignified cinematic portrait of Elrond of Rivendell, dark-haired Elven lord with silver circlet "
                "and deep starry grey eyes wearing blue-and-silver war robes, autumn pines of Imladris behind him"
            ),
        },
        {
            "slug": "isildur_last_alliance",
            "name": "Isildur, Son of Elendil (Wielder of Narsil)",
            "kind": "new_character",
            "reason": "Part IX climactic hero cutting the One Ring from Sauron on Orodruin",
            "prompt": (
                "Dramatic battle portrait of Isildur, rugged dark-haired King of Gondor in ash-streaked Númenórean steel armor "
                "and crimson cloak, volcanic embers of Mount Doom glowing behind him"
            ),
        },
        {
            "slug": "gil_galad_high_king",
            "name": "High King Gil-galad (Last High King of the Noldor)",
            "kind": "new_character",
            "reason": "Part IX Last Alliance commander wielding the silver spear Aeglos",
            "prompt": (
                "Majestic heroic portrait of High King Gil-galad of Lindon, tall dark-haired Noldorin Elf king in gleaming "
                "sapphire-and-silver starred armor holding the bright silver spear Aeglos, twilight banners of the Last Alliance behind him"
            ),
        },
        {
            "slug": "sauron_dark_lord_mordor",
            "name": "Sauron, Dark Lord of Mordor (Bearer of the One Ring)",
            "kind": "returning_evolved",
            "reason": "Part IX War of the Last Alliance: towering blackened-steel Dark Lord upon the slopes of Orodruin",
            "prompt": (
                "Terrifying mythic portrait of Sauron Dark Lord of Mordor, towering spiked blackened-iron armored figure with "
                "jagged obsidian helm and blazing fiery slit eyes, a single molten gold ring gleaming on his gauntleted hand, "
                "volcanic red ash skies of Mount Doom behind him"
            ),
        },
        {
            "slug": "cirdan_shipwright_havens",
            "name": "Círdan the Shipwright (Lord of the Grey Havens)",
            "kind": "new_character",
            "reason": "Part IX keeper of Narya and master of Mithlond welcoming the Istari and Last Ship",
            "prompt": (
                "Ancient wise portrait of Círdan the Shipwright, tall silver-bearded eldest Elf of Middle-earth with deep luminous grey eyes "
                "wearing pale sea-grey cloak and faint ruby ring on his hand, misty white swan-ships at the Grey Havens behind him"
            ),
        },
        {
            "slug": "gandalf_olorin_istari",
            "name": "Gandalf the Grey (Olórin of the Istari)",
            "kind": "new_character",
            "reason": "Part IX Third Age: arrival of the Grey Pilgrim receiving Narya from Círdan",
            "prompt": (
                "Iconic cinematic portrait of Gandalf the Grey, weathered wise silver-bearded wizard with twinkling deep eyes beneath "
                "a tall travel-worn grey cloak and wooden staff, misty harbor lanterns of Mithlond glowing softly behind him"
            ),
        },
    ],
}

EVOLUTION_KEYWORDS = (
    "elder", "older", "aged", "grey-haired", "wounded", "scarred", "one-handed", "maimed",
    "disguise", "disguised", "cloak of shadow", "black armor", "black sword", "mormegil",
    "dragon-helm", "outlaw", "captive", "chained", "crowned", "corrupted", "full-grown",
)


def load_worker_token() -> str:
    tok = (os.environ.get("WORKER_API_TOKEN") or os.environ.get("MOVIETIME_WORKER_TOKEN") or "").strip()
    if tok:
        return tok
    for env_p in (WORKSPACE / ".env", WORKSPACE / "companion-gpu-worker/companion_secrets.json"):
        if not env_p.exists():
            continue
        txt = env_p.read_text(encoding="utf-8", errors="ignore")
        if env_p.suffix == ".json":
            try:
                d = json.loads(txt)
                if d.get("worker_token"):
                    return str(d["worker_token"]).strip()
            except Exception:
                pass
        else:
            for line in txt.splitlines():
                if line.strip().startswith("WORKER_API_TOKEN="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def r2_object_exists(cloud_url: str, token: str, r2_key: str) -> bool:
    if not token:
        return False
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{cloud_url}/api/r2/object/{encoded}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="HEAD",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return resp.status == 200
    except urllib.error.HTTPError as he:
        if he.code == 405:
            # Fallback small GET check if HEAD isn't routed
            greq = urllib.request.Request(
                f"{cloud_url}/api/r2/object/{encoded}",
                headers={"Authorization": f"Bearer {token}", "User-Agent": UA, "Range": "bytes=0-15"},
                method="GET",
            )
            try:
                with urllib.request.urlopen(greq, timeout=12) as gresp:
                    return gresp.status in (200, 206)
            except Exception:
                return False
        return False
    except Exception:
        return False


def query_local_episode_signals(episode_num: int) -> dict[str, Any]:
    """Optional enrichment from local PostgreSQL: detects DB characters referenced in this episode's shots
    that lack portraits or exhibit evolution keywords in action_prompt/dialogue."""
    if not (WORKSPACE / "node_modules/pg").exists():
        return {"dbAvailable": False, "dbCharacters": [], "dynamicEvolutions": []}
    js = r"""
const { Pool } = require('pg');
const epNum = Number(process.argv[1]);
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
(async () => {
  const ep = await pool.query('SELECT id, title FROM episodes WHERE episode_number = $1 LIMIT 1', [epNum]);
  const epRow = ep.rows[0] || null;
  const chars = await pool.query('SELECT id, name, role, wardrobe, prompt_dna, reference_images_json FROM characters ORDER BY name');
  let shots = [];
  if (epRow) {
    const sh = await pool.query('SELECT shot_number, action_prompt, dialogue_json FROM shots WHERE episode_id = $1 ORDER BY shot_number', [epRow.id]);
    shots = sh.rows;
  }
  process.stdout.write(JSON.stringify({ ep: epRow, chars: chars.rows, shots }));
  await pool.end();
})().catch(() => process.exit(1));
"""
    env = os.environ.copy()
    env_p = WORKSPACE / ".env"
    if "DATABASE_URL" not in env and env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("DATABASE_URL="):
                env["DATABASE_URL"] = ln.split("=", 1)[1].strip().strip('"').strip("'")
                break
    try:
        p = subprocess.run(["node", "-e", js, str(episode_num)], cwd=str(WORKSPACE), env=env, capture_output=True, text=True, timeout=15)
        if p.returncode != 0 or not p.stdout.strip():
            return {"dbAvailable": False, "dbCharacters": [], "dynamicEvolutions": []}
        data = json.loads(p.stdout)
    except Exception:
        return {"dbAvailable": False, "dbCharacters": [], "dynamicEvolutions": []}

    combined_text_parts = []
    for sh in data.get("shots") or []:
        combined_text_parts.append(str(sh.get("action_prompt") or ""))
        dlg = sh.get("dialogue_json") or []
        if isinstance(dlg, str):
            try:
                dlg = json.loads(dlg)
            except Exception:
                dlg = []
        for d in dlg:
            combined_text_parts.append(str(d.get("character") or "") + " " + str(d.get("line") or ""))
    ep_text_l = "\n".join(combined_text_parts).lower()

    dynamic_evos = []
    for c in data.get("chars") or []:
        cname = str(c.get("name") or "").strip()
        if not cname:
            continue
        first_word = re.split(r"[\s(]+", cname)[0].lower()
        if len(first_word) < 4:
            continue
        mentions = ep_text_l.count(first_word)
        if mentions == 0:
            continue
        refs = c.get("reference_images_json")
        if isinstance(refs, str):
            try:
                refs = json.loads(refs)
            except Exception:
                refs = []
        has_refs = isinstance(refs, list) and len(refs) > 0
        # Check if any evolution cue appears near character mentions in this episode
        evo_hits = [kw for kw in EVOLUTION_KEYWORDS if kw in ep_text_l]
        if not has_refs:
            slug = slugify_ascii(cname) + f"_part{episode_num}"
            dynamic_evos.append({
                "slug": slug,
                "name": f"{cname} (Part {episode_num} Reference)",
                "kind": "db_missing_portrait",
                "reason": f"Appears {mentions}x in Part {episode_num} shots with 0 reference portraits linked in DB",
                "prompt": f"Painterly portrait of {cname}. {str(c.get('prompt_dna') or '')}. Wardrobe: {str(c.get('wardrobe') or '')}".strip(),
                "mentions": mentions,
                "evoCues": evo_hits[:4],
            })
    return {
        "dbAvailable": True,
        "episodeTitle": (data.get("ep") or {}).get("title") or f"Part {episode_num}",
        "shotCount": len(data.get("shots") or []),
        "dbCharactersCount": len(data.get("chars") or []),
        "dynamicEvolutions": dynamic_evos,
    }


def enqueue_character_portrait(
    cloud_url: str,
    token: str,
    episode_num: int,
    item: dict[str, Any],
    target_backend: str,
    model_override: str,
) -> dict[str, Any]:
    collection = f"part{episode_num}_evolution"
    pw = 896 if target_backend == "apple_mlx_mps" else 1024
    ph = 896 if target_backend == "apple_mlx_mps" else 1024
    payload = {
        "projectId": PROJ_ID,
        "jobType": "character_portrait",
        "targetBackend": target_backend,
        "priority": 29,  # Higher than episode keyframes/videos so character portraits always finish FIRST!
        "label": f"Part {episode_num} Character · {item['name']}",
        "prompt": f"{item['prompt']}, {HOUSE_STYLE}",
        "params": {
            "collection": collection,
            "characterSlug": item["slug"],
            "angle": "front",
            "width": pw,
            "height": ph,
            "steps": 8 if ("turbo" in model_override.lower() or "schnell" in model_override.lower()) else 20,
            "modelOverride": model_override,
            "autoQa": True,
            "episodeNumber": episode_num,
            "evolutionKind": item.get("kind", "new_character"),
            "evolutionReason": item.get("reason", ""),
        },
    }
    req = urllib.request.Request(
        f"{cloud_url}/api/jobs",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run_for_episode(episode_num: int, backend_override: str | None, dry_run: bool) -> dict[str, Any]:
    token = load_worker_token()
    target_backend = backend_override or ("nvidia_cuda" if episode_num == 5 else "apple_mlx_mps")
    # Mac uses fast already-cached Z-Image-Turbo; RTX 3090 can use Z-Image-Turbo for fast consistent character plates
    model_override = "Tongyi-MAI/Z-Image-Turbo"
    collection = f"part{episode_num}_evolution"

    curated = list(PART_CHARACTER_ARCS.get(episode_num, []))
    db_info = query_local_episode_signals(episode_num)

    # Merge curated evolution arcs + any DB characters missing portraits (dedup by slug prefix)
    seen_prefixes = {re.sub(r"_part\d+.*$", "", c["slug"]).split("_")[0] for c in curated}
    candidates = list(curated)
    for dyn in db_info.get("dynamicEvolutions") or []:
        prefix = dyn["slug"].split("_")[0]
        if prefix not in seen_prefixes:
            candidates.append(dyn)
            seen_prefixes.add(prefix)

    already_ready = []
    to_generate = []
    enqueued = []

    char_dir = WORKSPACE / "data/projects" / PROJ_ID / "characters" / collection
    char_dir.mkdir(parents=True, exist_ok=True)

    for item in candidates:
        slug = item["slug"]
        local_png = char_dir / f"{slug}.png"
        r2_key = f"projects/{PROJ_ID}/characters/{collection}/{slug}.png"
        exists_local = local_png.exists() and local_png.stat().st_size > 10_000
        exists_r2 = False if exists_local else r2_object_exists(CLOUD_URL, token, r2_key)
        if exists_local or exists_r2:
            already_ready.append({"slug": slug, "name": item["name"], "r2Key": r2_key, "source": "local" if exists_local else "r2"})
        else:
            to_generate.append({**item, "r2Key": r2_key})
            if not dry_run and token:
                try:
                    res = enqueue_character_portrait(CLOUD_URL, token, episode_num, item, target_backend, model_override)
                    enqueued.append({"slug": slug, "name": item["name"], "jobId": res.get("id"), "backend": target_backend})
                except Exception as e:
                    enqueued.append({"slug": slug, "name": item["name"], "error": str(e)})

    report = {
        "ok": True,
        "episode": episode_num,
        "collection": collection,
        "targetBackend": target_backend,
        "model": model_override,
        "dryRun": dry_run,
        "canonProtected": True,
        "dbSummary": {
            "dbAvailable": db_info.get("dbAvailable"),
            "shotCount": db_info.get("shotCount", 0),
            "dbCharactersCount": db_info.get("dbCharactersCount", 0),
        },
        "totalPlanned": len(candidates),
        "alreadyReadyCount": len(already_ready),
        "missingOrEvolvedCount": len(to_generate),
        "enqueuedCount": len([e for e in enqueued if e.get("jobId")]),
        "alreadyReady": already_ready,
        "toGenerate": [{"slug": x["slug"], "name": x["name"], "kind": x.get("kind"), "reason": x.get("reason")} for x in to_generate],
        "enqueued": enqueued,
    }

    audit_path = WORKSPACE / "data/projects" / PROJ_ID / "characters" / f"part{episode_num}_evolution_audit.json"
    audit_path.parent.mkdir(parents=True, exist_ok=True)
    audit_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main():
    ap = argparse.ArgumentParser(description="Ensure new and evolved character portraits exist for each Silmarillion Part.")
    ap.add_argument("--episode", default="5", help="Episode number (5..9, or 'all')")
    ap.add_argument("--backend", default="", help="Override target backend (nvidia_cuda, apple_mlx_mps, any)")
    ap.add_argument("--dry-run", action="store_true", help="Audit only without enqueuing Cloud Studio render jobs")
    args = ap.parse_args()

    ep_arg = str(args.episode).strip().lower()
    eps = [5, 6, 7, 8, 9] if ep_arg == "all" else [int(ep_arg)]
    results = [run_for_episode(ep, args.backend.strip() or None, args.dry_run) for ep in eps]
    summary = results[0] if len(results) == 1 else {"ok": True, "episodes": results}
    print("CHARACTER_EVOLUTION_RESULT:" + json.dumps(summary), flush=True)


if __name__ == "__main__":
    main()
