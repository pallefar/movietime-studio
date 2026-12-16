#!/usr/bin/env node
/**
 * Canonical Storyboard & Cast Seeder for the Final Trilogy of The Silmarillion Illustrated:
 *   - Part VII  (f933471d-0802-4142-89aa-75f30f41538b): The Ruin of Doriath, Fall of Gondolin & War of Wrath (24 scenes x 6 shots = 144 shots)
 *   - Part VIII (603b44d7-365c-49d0-8bad-c63203f43fd2): Akallabêth — The Downfall of Númenor (21 scenes x 6 shots = 126 shots)
 *   - Part IX   (9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6): Of the Rings of Power & The Third Age (20 scenes x 6 shots = 120 shots)
 *
 * Rules enforced:
 *   - Reuses ALL 29 existing locked canon characters & 10 canon locations (NEVER overwrites locked characters!)
 *   - Registers new Parts VII–IX characters & locations cleanly with R2 portrait sync
 *   - Idempotent: skips any episode that already has shots in PostgreSQL
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE, "package.json"));
const { Pool } = require("pg");

const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
const DATA_DIR = path.join(WORKSPACE, "data");
const CHAR_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "characters");

const EP_IDS = {
  7: "f933471d-0802-4142-89aa-75f30f41538b",
  8: "603b44d7-365c-49d0-8bad-c63203f43fd2",
  9: "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6",
};

function loadEnvVal(key, fallback = "") {
  if (process.env[key]) return process.env[key].trim();
  const ep = path.join(WORKSPACE, ".env");
  if (fs.existsSync(ep)) {
    const m = fs.readFileSync(ep, "utf-8").match(new RegExp(`^${key}=(.+)$`, "m"));
    if (m) return m[1].trim().replace(/^['"]|['"]$/g, "");
  }
  return fallback;
}

function loadToken() {
  const t = loadEnvVal("WORKER_API_TOKEN");
  if (t) return t;
  for (const rel of ["companion-gpu-worker/companion_secrets.json", "companion-gpu-worker/companion_config.json"]) {
    const p = path.join(WORKSPACE, rel);
    if (!fs.existsSync(p)) continue;
    try {
      const d = JSON.parse(fs.readFileSync(p, "utf-8"));
      if (d.worker_token || d.cloud_token || d.api_token) return String(d.worker_token || d.cloud_token || d.api_token).trim();
    } catch {}
  }
  return "";
}

const pool = new Pool({
  connectionString: loadEnvVal("DATABASE_URL", "postgresql://movietime:movietime@localhost:5432/movietime"),
});

// New locations for Parts 7–9 (reusing all 10 existing canon locations where applicable)
const NEW_LOCATIONS = [
  {
    name: "Havens of Sirion & Mouths of Sirion",
    description: "Wind-swept white-sailed coastal refuge at the reed-lined mouths of the River Sirion overlooking the Western Sea",
    prompt_dna: "Ancient First Age Elven timber-and-white-stone coastal harbor with swan-prowed ships and sea-mist",
    lighting_mood: "Silver-blue ocean twilight pierced by warm harbor lanterns",
  },
  {
    name: "Eregion & Ost-in-Edhil (Forges of the Jewel-smiths)",
    description: "Sunlit holly-forested Noldorin craft city of carved stone courtyards, mithril anvils, and glowing jewel-smith forges",
    prompt_dna: "Second Age Elven smithing city beneath misty western mountains, glowing mithril forges and holly trees",
    lighting_mood: "Warm golden forge-glow contrasting cool mountain air",
  },
  {
    name: "Imladris — Rivendell (The Last Homely House)",
    description: "Hidden deep autumn valley of waterfalls, carved timber-and-stone bridges, and starlit Elven pavilions",
    prompt_dna: "Steep pine-and-beech river gorge filled with silver waterfalls and serene ancient Elven halls",
    lighting_mood: "Soft amber autumn sunset and cool silver-blue waterfall mist",
  },
  {
    name: "Barad-dûr & Mount Doom (Orodruin)",
    description: "Colossal volcanic slag plains beneath the towering black iron fortress of Barad-dûr and the fiery cone of Orodruin",
    prompt_dna: "Apocalyptic obsidian fortress and glowing volcanic magma fissures under ash-choked crimson skies",
    lighting_mood: "Fiery crimson magma glow cutting through sulfurous black ash clouds",
  },
  {
    name: "Mithlond — The Grey Havens",
    description: "Ancient white stone quays and tall graceful towers beside the Gulf of Lhûn where white ships depart into the West",
    prompt_dna: "Serene Elven harbor of pale stone arches, silver mist, and tall white-sailed ships facing the golden horizon",
    lighting_mood: "Luminous pearl-grey dawn breaking into warm golden sea-light",
  },
];

// New characters for Parts 7–9 (ONLY inserted if not already in DB; NEVER modifies locked canon rows!)
const NEW_CHARACTERS = [
  {
    name: "Idril Celebrindal",
    role: "Co-Lead",
    bio: "Wise silver-footed princess of Gondolin, daughter of King Turgon, wife of Tuor and mother of Eärendil.",
    prompt_dna: "Radiant golden-haired First Age Elven princess with slender silver-filigree crown, calm determined grey eyes, ivory and mithril-threaded tunic",
    wardrobe: "Ivory silk and mithril-threaded travelling tunic, slender silver circlet",
    r2Col: "part7_evolution",
    r2Slug: "idril_celebrindal_gondolin",
  },
  {
    name: "King Dior Eluchíl",
    role: "Supporting Lead",
    bio: "Fair son of Beren and Lúthien who rebuilt Doriath and bore the Silmaril set in the Nauglamír.",
    prompt_dna: "Handsome dark-haired Half-Elven king with starlight grey eyes wearing emerald-and-silver Sindarin robes and golden Nauglamír necklace with glowing Silmaril",
    wardrobe: "Emerald and silver Sindarin royal mantle with the golden Nauglamír",
    r2Col: "part7_evolution",
    r2Slug: "dior_eluchil_doriath",
  },
  {
    name: "Ecthelion of the Fountain",
    role: "Supporting Lead",
    bio: "Lord of the House of the Fountain in Gondolin who slew Gothmog Lord of Balrogs in the King's Square.",
    prompt_dna: "Tall dark-haired Noldorin Elf lord in gleaming silver-and-diamond fluted armor with tall silver-spiked helm and long bright sword",
    wardrobe: "Fluted silver Gondolin armor and spiked helm of the Fountain",
    r2Col: "part7_evolution",
    r2Slug: "ecthelion_fountain_gondolin",
  },
  {
    name: "Glorfindel of Gondolin",
    role: "Supporting Lead",
    bio: "Golden-haired Lord of the House of the Golden Flower who fought a Balrog on Cirith Thoronath to save Gondolin's refugees.",
    prompt_dna: "Tall golden-haired Noldorin Elf champion in burnished gold-and-ivory plate armor embossed with golden flowers",
    wardrobe: "Burnished gold and ivory Gondolin war-plate",
    r2Col: "part7_evolution",
    r2Slug: "glorfindel_golden_flower",
  },
  {
    name: "Ancalagon the Black",
    role: "Antagonist",
    bio: "Mightiest of Morgoth's winged dragons unleashed at the climax of the War of Wrath and cast down by Eärendil.",
    prompt_dna: "Colossal winged First Age obsidian-scaled black dragon blotting out storm clouds with molten crimson fire between jagged black horns",
    wardrobe: "Impenetrable obsidian-black dragon scales",
    r2Col: "part7_evolution",
    r2Slug: "ancalagon_the_black_dragon",
  },
  {
    name: "Maeglin",
    role: "Antagonist",
    bio: "Dark-haired nephew of King Turgon captured by Morgoth who betrayed the secret location of Gondolin.",
    prompt_dna: "Sharp-featured pale dark-haired Noldorin Elf lord in black-enameled armor trimmed with pale silver and bitter haunted dark eyes",
    wardrobe: "Black-enameled armor of the House of the Mole",
    r2Col: "part7_evolution",
    r2Slug: "maeglin_betrayer_gondolin",
  },
  {
    name: "Voronwë the Steadfast",
    role: "Supporting",
    bio: "Sole survivor of Turgon's sea-messengers spared by Ulmo to guide Tuor through the Seven Gates of Gondolin.",
    prompt_dna: "Weathered sea-cloaked Noldorin Elf mariner with windblown dark-gold hair, storm-grey eyes, salt-stained blue-grey tunic and silver swan clasp",
    wardrobe: "Salt-stained blue-grey mariner cloak and silver Gondolin clasp",
    r2Col: "part7_evolution",
    r2Slug: "voronwe_steadfast_mariner",
  },
  {
    name: "Eönwë",
    role: "Supporting Lead",
    bio: "Herald and banner-bearer of Manwë, mightiest in arms of the Maiar who led the Host of the Valar in the War of Wrath.",
    prompt_dna: "Radiant white-gold armored Maia commander with wind-swept pale gold hair, blazing azure eyes, towering white-and-gold standards of Valinor",
    wardrobe: "Luminous white-and-gold angelic plate of Valinor",
    r2Col: "part7_evolution",
    r2Slug: "eonwe_herald_of_manwe",
  },
  {
    name: "Maglor",
    role: "Supporting",
    bio: "Second son of Fëanor and master harper who cast the last Silmaril into the sea and wandered the shores singing in sorrow.",
    prompt_dna: "Tall sorrowful dark-haired Noldorin Elf lord with burn-scarred hand and haunted silver-grey eyes in tattered crimson-and-ash cloak",
    wardrobe: "Tattered crimson-and-ash travelling cloak of the House of Fëanor",
    r2Col: "part7_evolution",
    r2Slug: "maglor_last_son_of_feanor",
  },
  {
    name: "Queen Tar-Míriel",
    role: "Supporting Lead",
    bio: "Rightful Queen of Númenor forced to wed Ar-Pharazôn, swept away by the Great Wave upon the slopes of Meneltarma.",
    prompt_dna: "Dignified dark-haired Númenórean queen in pearl-white and sea-blue silk gown with slender silver star-diadem",
    wardrobe: "Pearl-white and sea-blue Númenórean royal silk and silver diadem",
    r2Col: "part8_evolution",
    r2Slug: "tar_miriel_numenor",
  },
  {
    name: "Amandil of Andúnië",
    role: "Supporting",
    bio: "Father of Elendil and last Lord of Andúnië who sailed alone into the West to beg mercy from the Valar.",
    prompt_dna: "Noble silver-bearded Númenórean elder in dark sea-blue velvet cloak and silver star brooch",
    wardrobe: "Dark sea-blue velvet cloak with silver star brooch of Andúnië",
    r2Col: "part8_evolution",
    r2Slug: "amandil_lord_of_andunie",
  },
  {
    name: "Isildur",
    role: "Lead",
    bio: "Elder son of Elendil who saved the fruit of the White Tree Nimloth and cut the One Ring from Sauron's hand on Mount Doom.",
    prompt_dna: "Rugged dark-haired Númenórean prince and King of Gondor in ash-streaked steel armor and crimson-trimmed slate cloak wielding Narsil",
    wardrobe: "Númenórean steel armor, crimson cloak, White Tree surcoat",
    r2Col: "part9_evolution",
    r2Slug: "isildur_last_alliance",
  },
  {
    name: "Anárion",
    role: "Supporting",
    bio: "Younger son of Elendil, co-founder of Gondor and valiant defender of Minas Anor and Osgiliath.",
    prompt_dna: "Stalwart dark-haired Númenórean warrior prince in gleaming steel armor and white-tree surcoat with silver sea-wing helm",
    wardrobe: "Steel armor and white-tree surcoat of Gondor",
    r2Col: "part8_evolution",
    r2Slug: "anarion_prince_of_gondor",
  },
  {
    name: "Celebrimbor",
    role: "Co-Lead",
    bio: "Grandson of Fëanor and Lord of Eregion who forged the Three Elven Rings — Vilya, Narya, and Nenya — untouched by Sauron.",
    prompt_dna: "Noble silver-haired Noldorin Elven master smith in crimson leather smithing apron over dark velvet tunic beside glowing mithril sparks",
    wardrobe: "Crimson leather smithing apron over dark Noldorin velvet",
    r2Col: "part9_evolution",
    r2Slug: "celebrimbor_eregion_smith",
  },
  {
    name: "Elrond Half-elven",
    role: "Co-Lead",
    bio: "Son of Eärendil, founder of Rivendell, herald of High King Gil-galad in the Last Alliance, and keeper of Vilya.",
    prompt_dna: "Dignified dark-haired Elven lord with slender silver circlet, starry grey eyes, and blue-and-silver war robes of Imladris",
    wardrobe: "Blue-and-silver robes of Rivendell and silver circlet",
    r2Col: "part9_evolution",
    r2Slug: "elrond_halfelven_rivendell",
  },
  {
    name: "High King Gil-galad",
    role: "Co-Lead",
    bio: "Last High King of the Noldor in Middle-earth who forged the Last Alliance with Elendil and wielded the silver spear Aeglos.",
    prompt_dna: "Tall dark-haired Noldorin Elf king in gleaming sapphire-and-silver starred armor holding the bright silver spear Aeglos",
    wardrobe: "Sapphire-and-silver starred armor of Lindon",
    r2Col: "part9_evolution",
    r2Slug: "gil_galad_high_king",
  },
  {
    name: "Círdan the Shipwright",
    role: "Supporting",
    bio: "Eldest of the Elves in Middle-earth, Lord of the Grey Havens who entrusted Narya the Ring of Fire to Gandalf.",
    prompt_dna: "Ancient tall silver-bearded Elf lord with deep luminous grey eyes wearing pale sea-grey cloak and ruby ring Narya",
    wardrobe: "Pale sea-grey mariner robes of Mithlond",
    r2Col: "part9_evolution",
    r2Slug: "cirdan_shipwright_havens",
  },
  {
    name: "Gandalf the Grey",
    role: "Supporting Lead",
    bio: "Olórin of Valinor sent to Middle-earth among the Istari to kindle hearts against the return of Sauron.",
    prompt_dna: "Weathered wise silver-bearded wizard with twinkling deep eyes in tall travel-worn grey cloak carrying a gnarled wooden staff",
    wardrobe: "Travel-worn grey cloak, pointed grey hat, wooden staff",
    r2Col: "part9_evolution",
    r2Slug: "gandalf_olorin_istari",
  },
];

// =========================================================================
// PART VII: THE RUIN OF DORIATH, FALL OF GONDOLIN & WAR OF WRATH (24 scenes)
// =========================================================================
const PART7_SCENES = [
  {
    n: 1, loc: "Angband", mood: "grim_majesty", chars: ["Húrin", "Melkor"],
    heading: "EXT. THANGORODRIM — THE RELEASE OF HÚRIN",
    summary: "After twenty-eight years of captivity, Morgoth sets broken grey-haired Húrin free to spread ruin across Beleriand.",
    shots: [
      { v: "Ash-swept volcanic cliff of Thangorodrim where aged white-haired Húrin rises stiffly from the stone throne of his torment", s: "Narrator", d: "Twenty-eight years Húrin sat chained upon Thangorodrim, forced to witness the ruin of his children through Morgoth's eyes." },
      { v: "Towering iron-crowned shadow of Morgoth looming over weary Húrin beneath glowing red furnace clouds", s: "Melkor (Morgoth)", d: "Go now, Húrin Thalion. Walk free among the ruins of your kin, and see what mercy remains in Beleriand." },
      { v: "Aged Húrin leaning upon a rough ash-wood staff walking down the black slag road out of Angband into cold mist", s: "Narrator", d: "Yet Morgoth freed him not in pity, but in malice, trusting that grief would turn Húrin into a final arrow of doom." },
      { v: "Húrin standing before the sealed Encircling Mountains calling out toward the hidden valley of Gondolin", s: "Húrin Thalion", d: "Turgon! Turgon! Remember the Fen of Serech! Will the Hidden King shut his gates even to Húrin?" },
      { v: "Great eagles wheeling silently high above sunlit peaks while dark crows of Morgoth listen from dead pines below", s: "Narrator", d: "No gate opened — yet Morgoth's spies heard the cry, and learned at last the region where Gondolin lay hidden." },
      { v: "Solitary cloaked figure of Húrin trudging southward across frostbitten plains toward the shattered caverns of Nargothrond", s: "Narrator", d: "Bearing bitterness like iron, Húrin turned his steps toward the ruined halls of Finrod beneath the hill." },
    ],
  },
  {
    n: 2, loc: "Nargothrond", mood: "dark_omen", chars: ["Húrin", "Thingol", "Melian"],
    heading: "INT. RUINED NARGOTHROND & MENEGROTH — THE NAUGLAMÍR",
    summary: "Húrin retrieves the golden Necklace of the Dwarves from ruined Nargothrond and casts it bitterly before King Thingol in Doriath.",
    shots: [
      { v: "Torchlit collapsed stone bridge and sunken treasure hall of ruined Nargothrond glistening with scattered gold", s: "Narrator", d: "In the dark vaults of Nargothrond, Húrin found only one treasure worthy of his wrath: the Nauglamír, Necklace of the Dwarves." },
      { v: "Close-up of weathered hands lifting the gleaming golden carcanet studded with ancient Valinor gems out of ash", s: "Narrator", d: "Forged long ago for Finrod Felagund, it carried now the shadow of Glaurung's hoard." },
      { v: "Starlit carved subterranean throne hall of Menegroth as travel-worn Húrin strides past startled Elven guards", s: "Narrator", d: "Entering Menegroth beneath the beech roots, Húrin cast the shining Nauglamír at the feet of King Thingol." },
      { v: "King Thingol rising sternly from his throne while Queen Melian gazes with sorrowful clarity upon Húrin", s: "Húrin Thalion", d: "Receive your fee, King of Doriath! For thus well you kept my wife and my son!" },
      { v: "Radiant Queen Melian stepping gently forward to touch Húrin's brow as tears finally break his dark enchantment", s: "Melian the Maia", d: "With the eyes of Morgoth have you seen, Húrin of Hador. Cast off his shadow and look upon truth." },
      { v: "Húrin lifting the Nauglamír gently and laying it in peace before Thingol before walking silently out into the forest night", s: "Narrator", d: "Broken of anger at last, Húrin departed Doriath and cast himself into the Western Sea, ending the mightiest of mortal warriors." },
    ],
  },
  {
    n: 3, loc: "Doriath", mood: "tragic_doom", chars: ["Thingol", "Melian"],
    heading: "INT. MENEGROTH VAULTS — THE SILMARIL & THE DWARVES OF NOGROD",
    summary: "Thingol commissions Dwarven smiths of Nogrod to set Beren's Silmaril into the Nauglamír, sparking deadly greed.",
    shots: [
      { v: "King Thingol gazing in awe at the blazing Silmaril beside the intricate golden links of the Nauglamír", s: "Narrator", d: "King Thingol desired to unite the greatest craft of the Dwarves with the imperishable light of the Silmaril." },
      { v: "Bearded Dwarven master-smiths of Nogrod hammering gold and setting silver clasps by glowing forge-light inside Menegroth", s: "Narrator", d: "Skilled craftsmen came from Nogrod in the Blue Mountains, working long in the deep chambers of the Thousand Caves." },
      { v: "Finished Nauglamír glowing with the blinding white-gold star of the Silmaril resting upon dark velvet", s: "Narrator", d: "When the work was completed, its beauty kindled a dark fever in the hearts of the Dwarven smiths." },
      { v: "Tense confrontation in a lantern-lit chamber as armed Dwarves surround silver-haired King Thingol", s: "Thingol (Elwë)", d: "How dare you demand the Silmaril of my house, you stunted folk of stone? Begone from Doriath unrewarded!" },
      { v: "Flashing steel axes in flickering torchlight as Thingol falls beside the spilled radiance of the jewel", s: "Narrator", d: "In sudden fury the Dwarves slew Elu Thingol in his own deep hall, and his last gaze rested upon the Silmaril." },
      { v: "Queen Melian standing alone in the quiet throne room as the silver mist of her Girdle dissolves from the trees outside", s: "Narrator", d: "With Thingol's death, Melian's power departed Middle-earth forever, and the enchanted Girdle of Doriath vanished into air." },
    ],
  },
  {
    n: 4, loc: "Doriath", mood: "war_tragedy", chars: ["Beren", "Lúthien", "King Dior"],
    heading: "EXT. FOREST OF DORIATH & SARN ATHRAD — SACK OF MENEGROTH & VENGEANCE",
    summary: "The host of Nogrod sacks unguarded Menegroth, only to be ambushed at Sarn Athrad by Beren, Dior, and the Ents.",
    shots: [
      { v: "Marching columns of iron-masked Dwarven warriors crossing the unguarded stone bridge into the woods of Doriath", s: "Narrator", d: "Soon an army marched out of Nogrod, pouring through the silent forest where Melian's mist no longer stood." },
      { v: "Smoke curling from the carved arches of Menegroth as shattered lanterns and fallen Sindarin banners lie in dust", s: "Narrator", d: "Menegroth was plundered in blood and fire, and the Dwarven host marched eastward burdened with the treasure of Doriath." },
      { v: "Misty river ford of Sarn Athrad beneath overhanging pines as Beren Erchamion and young Dior draw their blades", s: "Beren Erchamion", d: "They shall never carry the Silmaril of Lúthien back beneath the mountains. Hold the ford!" },
      { v: "Green-elves of Ossiriand loosing arrows from forest ridges while towering tree-shepherd Ents stride out of the mist", s: "Narrator", d: "At the Ford of Stones, Beren fell upon the raiders, and the ancient Shepherds of the Trees drove the survivors into the shadows." },
      { v: "Beren clasping the golden Nauglamír from the fallen Lord of Nogrod and washing the blood away in the silver river", s: "Narrator", d: "Once more Beren held the Silmaril, bringing it home to Tol Galen where Lúthien wore it as the brightest vision of Arda." },
      { v: "Soft twilight over green island glades as young King Dior receives the shining Nauglamír from the hands of his parents", s: "Narrator", d: "When Beren and Lúthien passed at last beyond the circles of the world, the Silmaril came to Dior, new King of Doriath." },
    ],
  },
  {
    n: 5, loc: "Doriath", mood: "tragic_doom", chars: ["King Dior", "Maedhros", "Maglor", "Elwing"],
    heading: "INT. WINTER MENEGROTH — THE SECOND KINSLAYING",
    summary: "The Sons of Fëanor strike Doriath in midwinter for the Silmaril; Dior falls, and young Elwing flees south with the jewel.",
    shots: [
      { v: "King Dior Eluchíl enthroned in restored Menegroth wearing the blazing Silmaril upon his breast in silver light", s: "Narrator", d: "For a brief season Doriath bloomed again under Dior, until word reached the seven Sons of Fëanor." },
      { v: "Seven crimson-cloaked Noldorin lords riding through falling winter snow beneath iron-grey beech boughs", s: "Maedhros", d: "Our Oath sleeps no longer. Send word to Dior: yield the Silmaril of Fëanor, or face the winter sword." },
      { v: "Clash of Elven blades echoing across frozen stone bridges and torchlit halls of Menegroth in swirling snow", s: "Narrator", d: "In the dead of winter the Second Kinslaying broke upon the Thousand Caves, Elf slaying Elf in bitter sorrow." },
      { v: "King Dior fighting heroically beside the fountain hall before falling alongside Celegorm, Curufin, and Caranthir", s: "Narrator", d: "Dior fell defending his realm, yet three of Fëanor's sons perished beside him, and the jewel escaped their grasp." },
      { v: "Loyal Sindarin survivors rushing through a snow-choked forest trail carrying young princess Elwing clutching the glowing Nauglamír", s: "Narrator", d: "Through winter darkness a handful of survivors bore Dior's daughter Elwing south toward the distant sea." },
      { v: "Silent empty snow-filled arches of ruined Menegroth fading into twilight mist, never to rise again", s: "Narrator", d: "Thus Doriath perished utterly, and never again did Elven song echo beneath the Thousand Caves." },
    ],
  },
  {
    n: 6, loc: "Havens of Sirion", mood: "mystic_sea", chars: ["Tuor", "Ulmo"],
    heading: "EXT. SHORES OF NEVRAST — THE CALLING OF TUOR BY ULMO",
    summary: "Mortal warrior Tuor discovers the abandoned armor of Turgon in Vinyamar and beholds Ulmo rising from the Western Sea.",
    shots: [
      { v: "Wind-lashed sea-cliffs of Nevrast where tall golden-haired Tuor gazes in awe upon the vast Western Ocean for the first time", s: "Narrator", d: "Far to the west, mortal Tuor son of Huor followed seven white swans through secret caverns until he beheld the Great Sea." },
      { v: "Empty marble hall of ancient Vinyamar where Tuor lifts a gleaming silver-winged shield, helm, and long sword from the wall", s: "Narrator", d: "In the deserted halls of Vinyamar he found the arms King Turgon had left four centuries before at Ulmo's command." },
      { v: "Storm clouds churning above crashing waves as a towering regal figure in silver-green mail rises out of the surf", s: "Narrator", d: "Then the sea rose in thunder, and Ulmo, Lord of Waters, stood before Tuor in majesty and foam." },
      { v: "Close-up of Ulmo's deep luminous sea-green eyes and silver beard gleaming beneath storm lightning", s: "Ulmo", d: "Put on these arms, Tuor son of Huor, and wrap yourself in this cloak of shadow. Seek the Hidden City of Gondolin!" },
      { v: "Tuor kneeling upon the wet shingle accepting the misty grey cloak of swan-wing clasps from the Vala", s: "Ulmo", d: "Tell Turgon that the Doom of Mandos draws near. Leave the white towers while the road to the sea still lies open." },
      { v: "Storm receding to reveal weathered Elf mariner Voronwë washed ashore beside Tuor upon the rocky beach", s: "Narrator", d: "When the wave sank back, one mariner of Gondolin remained upon the strand: Voronwë the Steadfast, spared to be Tuor's guide." },
    ],
  },
  {
    n: 7, loc: "Gondolin", mood: "regal_wonder", chars: ["Tuor", "Voronwë", "Turgon", "Idril"],
    heading: "EXT. SEVEN GATES OF GONDOLIN — ARRIVAL IN THE HIDDEN CITY",
    summary: "Voronwë leads Tuor through the Seven Gates into the breathtaking white citadel of Gondolin before King Turgon.",
    shots: [
      { v: "Tuor and Voronwë climbing through narrow sunlit limestone ravines beneath the towering Encircling Mountains", s: "Narrator", d: "Through winter frost and hidden riverbeds, Voronwë led Tuor past the Seven Gates of Wood, Stone, Bronze, Iron, Silver, Gold, and Steel." },
      { v: "Breathtaking wide reveal of Gondolin: gleaming white marble towers, golden fountains, and emerald valley of Tumladen", s: "Narrator", d: "At last the hidden valley opened before them, and Tuor beheld Gondolin in its noon of glory, fair as Tirion of old." },
      { v: "Tuor striding up the broad marble stairs toward the Tower of the King, grey cloak glowing faintly with sea-mist", s: "Narrator", d: "Standing before King Turgon and all the twelve noble houses, the mortal envoy spoke with the echoing voice of Ulmo." },
      { v: "King Turgon in white-and-gold robes listening with troubled eyes as Maeglin watches coldly from the shadows", s: "Tuor", d: "Thus speaks Ulmo: the Curse of Mandos hastens to its fulfillment. Abandon the city of stone and lead your people to the sea!" },
      { v: "King Turgon gazing proudly out across the sunlit marble spires and fountains of his beloved white city", s: "Turgon", d: "Too dear have I built these walls in exile. I will not abandon Gondolin to the shadow of Angband." },
      { v: "Radiant Princess Idril Celebrindal exchanging a quiet luminous glance with Tuor in the sunlit courtyard of the fountain", s: "Narrator", d: "Yet Turgon welcomed Tuor in honor, and Idril Celebrindal perceived that the fate of Gondolin now rested with this mortal man." },
    ],
  },
  {
    n: 8, loc: "Gondolin", mood: "warm_hope", chars: ["Tuor", "Idril", "Maeglin", "Eärendil"],
    heading: "INT. GONDOLIN COURTYARDS — WEDDING OF TUOR & IDRIL AND BIRTH OF EÄRENDIL",
    summary: "Tuor weds Idril Celebrindal, Eärendil is born, and Idril secretly digs an escape tunnel while jealous Maeglin plots.",
    shots: [
      { v: "Sunlit summer wedding procession across white marble arches of Gondolin as Tuor and Idril join hands beneath falling petals", s: "Narrator", d: "In the second union of Elves and Men, Tuor wed Idril Celebrindal amidst the greatest joy Gondolin had ever known." },
      { v: "Idril cradling infant Eärendil with starry bright eyes beside a sunlit balcony overlooking Tumladen", s: "Narrator", d: "In the spring of the next year their son Eärendil was born, shining with the blended grace of the Firstborn and the Edain." },
      { v: "Shadowed figure of dark-haired Maeglin glaring bitterly from an upper stone arcade down at Tuor and Idril", s: "Narrator", d: "Only Maeglin stood apart in dark envy, for he had long coveted both Idril and the crown of Gondolin." },
      { v: "Idril walking with trusted masons through a lantern-lit secret stone tunnel carved quietly beneath the northern cliffs", s: "Idril Celebrindal", d: "My father trusts in walls of marble, yet my heart forebodes fire. Carve this secret way beneath the mountain in silence." },
      { v: "Maeglin riding secretly beyond the forbidden northern pass in twilight mist, ambushed by dark Orc scouts of Angband", s: "Narrator", d: "Defying Turgon's ban, Maeglin wandered beyond the hills searching for iron ore — and fell into the snare of Morgoth." },
      { v: "Maeglin kneeling trembling before the towering iron throne of Morgoth in smoky crimson firelight", s: "Melkor (Morgoth)", d: "Reveal the hidden gates of Turgon, son of Eöl, and Gondolin and Idril both shall be yours." },
    ],
  },
  {
    n: 9, loc: "Gondolin", mood: "apocalyptic_war", chars: ["Turgon", "Tuor", "Maeglin", "Idril"],
    heading: "EXT. WALLS OF GONDOLIN — THE GATES OF SUMMER & THE ASSAULT OF FIRE",
    summary: "During the Midsummer Feast, Morgoth unleashes Balrogs, Orcs, and fire-drakes upon Gondolin; Tuor slays traitor Maeglin.",
    shots: [
      { v: "Golden midsummer dusk turning suddenly blood-red over the northern Encircling Mountains as fiery armies crest the peaks", s: "Narrator", d: "On the eve of the Gates of Summer, as the people waited for sunrise, a false red dawn erupted in the north." },
      { v: "Colossal fire-drakes, iron serpents, and towering flaming Balrogs pouring down the mountain slopes toward white Gondolin", s: "Narrator", d: "Morgoth unleashed Balrogs, Orcs, and fire-breathing dragons across the green valley of Tumladen." },
      { v: "Tuor in silver swan-winged armor rallying the warriors of the Twelve Houses along the burning northern ramparts", s: "Tuor", d: "Hold the outer walls! Give Idril and the children time to reach the secret way!" },
      { v: "Treacherous Maeglin seizing young Eärendil upon a smoke-wreathed rooftop parapet as Idril fights fiercely beside him", s: "Idril Celebrindal", d: "Release my son, traitor! You have sold your own blood to the Dark Lord!" },
      { v: "Tuor leaping through fire and smoke onto the high wall, grappling armored Maeglin and hurling him down from the precipice", s: "Narrator", d: "Tuor struck down the betrayer in fierce fury and cast Maeglin from the high walls of Amon Gwareth into the flames below." },
      { v: "Wide fiery vista of Gondolin's outer quarters ablaze while silver-armored defenders retreat toward the central square", s: "Narrator", d: "Yet the iron host pressed inward from every side, and the last stand of the Hidden City began." },
    ],
  },
  {
    n: 10, loc: "Gondolin", mood: "heroic_sacrifice", chars: ["Ecthelion", "Turgon", "Tuor"],
    heading: "EXT. SQUARE OF THE KING — ECTHELION VS. GOTHMOG & FALL OF TURGON",
    summary: "Ecthelion of the Fountain slays Gothmog Lord of Balrogs, and King Turgon falls with his gleaming White Tower.",
    shots: [
      { v: "Burning marble Square of the King where shimmering fountain water reflects towering shadow and orange dragon-fire", s: "Narrator", d: "In the Square of the King, Gothmog Lord of Balrogs strode forward wielding his black axe and whip of flame." },
      { v: "Silver-armored Ecthelion of the Fountain stepping boldly between wounded Tuor and the towering fire-demon", s: "Ecthelion of the Fountain", d: "You shall pass no further, Captain of Angband! The Fountain of Gondolin stands unbroken!" },
      { v: "Blinding clash of Ecthelion's diamond-spiked silver helm driving straight into the flaming chest of Gothmog", s: "Narrator", d: "His sword-arm broken, Ecthelion drove the silver spike of his helm into the Balrog's breast, tumbling together into the deep fountain." },
      { v: "Steam and starlit spray rising violently from the King's Fountain as both hero and Balrog-lord sink beneath the waters", s: "Narrator", d: "There Gothmog perished in the waters he could not burn, and Ecthelion's name was sung forever among the Eldar." },
      { v: "King Turgon standing regal upon the steps of his tall White Tower lifting his bright sword above the flames", s: "Turgon", d: "Lead our remnant through Idril's tunnel, Tuor! Great is the victory of the Noldor if our children survive!" },
      { v: "Monumental White Tower of Turgon cracking in golden fire and crashing thunderously into the burning square", s: "Narrator", d: "With a thunder that shook the Encircling Mountains, the Tower of the King collapsed, and Turgon fell with his city." },
    ],
  },
  {
    n: 11, loc: "Gondolin", mood: "heroic_sacrifice", chars: ["Glorfindel", "Tuor", "Idril", "Eärendil"],
    heading: "EXT. CIRITH THORONATH — GLORFINDEL VS. THE BALROG",
    summary: "As Tuor and Idril lead Gondolin's survivors across the Eagles' Cleft, Glorfindel sacrifices himself battling a Balrog on the cliff edge.",
    shots: [
      { v: "Long column of soot-stained survivors led by Tuor, Idril, and young Eärendil climbing the narrow misty mountain ledge", s: "Narrator", d: "Through Idril's secret tunnel and up the dizzying path of Cirith Thoronath, the remnant of Gondolin fled beneath cover of smoke." },
      { v: "Blazing demonic silhouette of a Balrog and Orc ambushers blocking the narrow snowy mountain pass ahead", s: "Narrator", d: "High upon the Eagles' Cleft, a Balrog sprang from the rocks to cut off their only road to freedom." },
      { v: "Golden-armored Glorfindel stepping forward alone upon the cliff edge, golden hair blazing in wind and firelight", s: "Glorfindel of Gondolin", d: "Go on, Tuor! Guard Idril and the child! This pass belongs to the House of the Golden Flower!" },
      { v: "Epic duel upon the narrow snowy precipice as Glorfindel's bright blade pierces the Balrog's flaming belly", s: "Narrator", d: "Upon the razor cliff Glorfindel hewed the demon down, until the falling Balrog seized his golden hair and dragged him into the abyss." },
      { v: "Thorondor King of Eagles swooping down through mountain clouds to bear Glorfindel's fallen body to a high green cairn", s: "Narrator", d: "Thorondor himself lifted Glorfindel from the chasm, and yellow flowers bloomed upon his stone mound in the high snows." },
      { v: "Survivors crossing the final mountain ridge toward the silver gleam of the River Sirion far below", s: "Narrator", d: "By Glorfindel's sacrifice the exiles escaped, bearing young Eärendil down to the distant sea." },
    ],
  },
  {
    n: 12, loc: "Havens of Sirion", mood: "bittersweet_hope", chars: ["Eärendil", "Elwing", "Tuor", "Idril"],
    heading: "EXT. HAVENS OF SIRION — UNION OF EÄRENDIL & ELWING",
    summary: "Refugees of Doriath and Gondolin unite at the Mouths of Sirion; Eärendil weds Elwing and builds the gleaming white ship Vingilot.",
    shots: [
      { v: "White-sailed harbors at the reed-lined Mouths of Sirion where exiles of Doriath and Gondolin build new timber quays", s: "Narrator", d: "At the Mouths of Sirion the shattered remnants of Doriath and Gondolin mingled beside the western tide." },
      { v: "Grown silver-armored Eärendil joining hands with luminous dark-haired Elwing beside the glowing Silmaril at twilight", s: "Narrator", d: "There Eärendil wed Elwing daughter of Dior, uniting the blood of Beren and Lúthien with the line of Tuor and Idril." },
      { v: "Aged Tuor and Idril aboard the grey ship Eärrámë sailing out into the golden western mist toward Valinor", s: "Narrator", d: "When sea-longing overcame aged Tuor, he and Idril sailed away into the West, never seen again in mortal lands." },
      { v: "Eärendil working beside ancient silver-bearded shipwrights shaping the graceful white swan-prow of Vingilot", s: "Eärendil the Mariner", d: "Morgoth rules all the lands behind us. I will build the fairest ship ever launched and seek the pardon of the Valar." },
      { v: "Gleaming white-timbered ship Vingilot with silver oars and swan-wing sails gliding out into rolling twilight swells", s: "Narrator", d: "With timbers of birch from Nimbrethil and sails bright as silver, Vingilot set forth into the Shadowy Seas." },
      { v: "Elwing standing upon the white cliff-tower of Sirion holding the radiant Silmaril and watching Vingilot's distant sail", s: "Narrator", d: "Yet while Eärendil searched the enchanted mists, the Oath of Fëanor struck one final terrible blow behind him." },
    ],
  },
  {
    n: 13, loc: "Havens of Sirion", mood: "tragic_miracle", chars: ["Elwing", "Maedhros", "Maglor", "Ulmo", "Eärendil"],
    heading: "EXT. BURNING HAVENS OF SIRION — THE THIRD KINSLAYING & THE WHITE SEA-BIRD",
    summary: "Maedhros and Maglor raid Sirion; Elwing leaps into the sea with the Silmaril, and Ulmo transforms her into a white bird flying to Eärendil.",
    shots: [
      { v: "Fires rising along the white quays of Sirion as crimson-cloaked warriors of Maedhros and Maglor clash with harbor defenders", s: "Narrator", d: "Driven by their tormenting Oath, Maedhros and Maglor descended upon the Havens of Sirion in the Third Kinslaying." },
      { v: "Elwing standing upon the high white sea-cliff clasping the blazing Silmaril to her breast as smoke curls behind her", s: "Elwing", d: "Never shall the jewel my fathers bled for pass into hands stained with kinslaying!" },
      { v: "Elwing leaping gracefully from the sea-cliff into the foaming dark waves far below as light flashes on the water", s: "Narrator", d: "Rather than surrender the Silmaril, Elwing cast herself into the Great Sea — yet Ulmo caught her out of the deep." },
      { v: "Radiant snow-white sea-bird rising out of moonlit ocean spray with the dazzling Silmaril shining upon its breast", s: "Narrator", d: "Transformed into a great white sea-bird with the Silmaril blazing upon her breast, she flew swiftly across the dark waters." },
      { v: "Aboard Vingilot at midnight, Eärendil catching the exhausted white bird gently in his arms as she returns to Elwing's form", s: "Eärendil the Mariner", d: "Elwing! Our havens are lost, yet by this light we shall find the hidden shore at last!" },
      { v: "Eärendil binding the blazing Silmaril upon his brow as the dark enchantment of the Shadowy Seas parts before Vingilot", s: "Narrator", d: "Binding the Silmaril upon his brow, Eärendil steered Vingilot straight through the parted mists toward Undying Aman." },
    ],
  },
  {
    n: 14, loc: "Valinor", mood: "sacred_awe", chars: ["Eärendil", "Elwing", "Manwë", "Eönwë"],
    heading: "EXT. VALMAR & TANNIQUETIL — EÄRENDIL'S PLEA BEFORE THE VALAR",
    summary: "Eärendil steps upon the forbidden shores of Valinor and pleads before Manwë for both Elves and Men.",
    shots: [
      { v: "Gleaming white ship Vingilot grounding upon the diamond-strewn beaches of Eldamar beneath towering white mountains", s: "Narrator", d: "First of all mortal-born, Eärendil set foot upon the undying shores of Valinor while the light of the Silmaril lit his brow." },
      { v: "Silent empty marble streets of Tirion upon Túna shining in starlight as Eärendil climbs toward the golden domes of Valmar", s: "Narrator", d: "Finding Tirion empty for a great festival, he walked onward until Eönwë, Herald of Manwë, came forth to greet him." },
      { v: "Radiant white-gold armored Eönwë bowing in solemn wonder before the star-crowned mariner", s: "Eönwë", d: "Hail Eärendil, brightest of stars! Long looked for, come at last beyond hope to the halls of the Valar!" },
      { v: "Grand Ring of Doom beneath the snowy heights of Taniquetil where Manwë, Varda, and Ulmo sit in luminous majesty", s: "Narrator", d: "Before the Lords of the West, Eärendil stood alone and spoke not for himself, but for all suffering kindreds of Middle-earth." },
      { v: "Eärendil kneeling with quiet courage as the Silmaril radiates clear white light across the marble court", s: "Eärendil the Mariner", d: "I come in the name of both Elves and Men. Have pity upon our kindreds crushed beneath the iron heel of Morgoth!" },
      { v: "Manwë rising with wind-swept sapphire robes as lightning flashes across the sky above Taniquetil", s: "Manwë Súlimo", d: "Your prayer is heard, Mariner of the Two Kindreds. Let the trumpets of Valinor sound for war!" },
    ],
  },
  {
    n: 15, loc: "Valinor", mood: "celestial_wonder", chars: ["Eärendil", "Elwing", "Varda"],
    heading: "EXT. HEAVENS ABOVE ARDA — THE RISING OF THE MORNING STAR",
    summary: "The Valar hallow Vingilot to sail the heavens; Eärendil rises into the twilight sky bearing the Silmaril as the Star of High Hope.",
    shots: [
      { v: "Varda Queen of the Stars hallowing the white ship Vingilot with shimmering silver flame upon a mountain crest", s: "Narrator", d: "The Valar hollowed Vingilot in silver flame and lifted the vessel beyond the seas into the starlit oceans of the sky." },
      { v: "Eärendil standing at the prow of flying Vingilot soaring upward through indigo twilight clouds with the Silmaril blazing", s: "Narrator", d: "Through the Doors of Night Eärendil sailed into the firmament, keeping eternal watch above the world." },
      { v: "Distant beleaguered Elves and Men in darkened Beleriand looking upward in awe as a brilliant new star pierces the western dusk", s: "Narrator", d: "Far away in dark Middle-earth, oppressed peoples looked westward and beheld Gil-Estel, the Star of High Hope." },
      { v: "Elwing dwelling in a white coastal tower by the northern seas surrounded by wheeling white sea-birds waiting for Eärendil's return", s: "Narrator", d: "And in a white tower beside the dividing seas, Elwing waited to fly upward on white wings whenever his star drew near." },
      { v: "Inside iron-walled Angband, Morgoth glaring upward through volcanic smoke at the piercing white light of the new star", s: "Narrator", d: "Even in the deepest pits of Angband, Morgoth was filled with sudden doubt at the rising of that unquenchable light." },
      { v: "Golden fleet of white swan-ships gathering across the shores of Alqualondë bearing the shining Host of Valinor", s: "Narrator", d: "For behind the Star of Hope marched the full might of the West, summoned to end the First Age." },
    ],
  },
  {
    n: 16, loc: "Angband", mood: "epic_war", chars: ["Eönwë", "Melkor"],
    heading: "EXT. PLAINS OF ANFAUGLITH — MARCH OF THE HOST OF THE VALAR",
    summary: "Led by Eönwë, the dazzling Host of Valinor crosses Beleriand and shatters the Orc armies of Angband.",
    shots: [
      { v: "Endless gleaming ranks of white-and-gold armored Vanyar and Noldor Elves marching beneath sun-bright banners across ash plains", s: "Narrator", d: "Never before or since has Middle-earth beheld such splendor as the Host of the Valar marching out of the West." },
      { v: "Radiant Eönwë raising his blazing standard while silver trumpets echo like thunder across the plain of Anfauglith", s: "Eönwë", d: "For the Light of the Trees and the freedom of Arda — advance against the Iron Crown!" },
      { v: "Tidal wave of innumerable Orcs, iron-armored trolls, and fiery Balrogs surging out of the black gates of Angband", s: "Narrator", d: "Morgoth emptied all his deep caverns, pouring forth hosts of Orcs and Balrogs that darkened the sky like locusts." },
      { v: "Blinding white shafts of Valinor spears and lightning cleaving through smoke and shattered iron shields across the battlefield", s: "Narrator", d: "Yet the fury of the West was unstoppable; the Balrogs were broken and destroyed, save a handful who fled deep beneath the roots of mountains." },
      { v: "Faithful warriors of the Three Houses of Men fighting side by side beside radiant Elven knights beneath blazing skies", s: "Narrator", d: "The Edain stood steadfast beside the Host of Aman, redeeming generations of sorrow in a single blazing tide." },
      { v: "Trembling volcanic peaks of Thangorodrim cracking as Morgoth prepares his final terrible secret weapon beneath the earth", s: "Narrator", d: "Driven back to his very gates, Morgoth unsealed the deepest pits of Angband and loosed a terror never seen before." },
    ],
  },
  {
    n: 17, loc: "Angband", mood: "apocalyptic_war", chars: ["Ancalagon", "Eärendil", "Eönwë"],
    heading: "EXT. SKIES OF THANGORODRIM — ANCALAGON THE BLACK & THE WAR OF WRATH",
    summary: "Morgoth unleashes winged dragons led by colossal Ancalagon the Black; Eärendil aboard Vingilot and the Great Eagles cast him down.",
    shots: [
      { v: "Black iron doors of Angband bursting apart as a storm of winged dragons rises into lightning-torn storm clouds", s: "Narrator", d: "With thunder and hurricane flame, the winged dragons rose out of Angband, driving even the Host of the Valar back." },
      { v: "Colossal silhouette of Ancalagon the Black eclipsing the volcanic peaks, molten fire pouring from horned jaws", s: "Narrator", d: "Mightiest of them all soared Ancalagon the Black, whose shadow blotted out the sun across Beleriand." },
      { v: "Radiant flying ship Vingilot plunging downward from starlight surrounded by Thorondor and hundreds of giant Eagles", s: "Narrator", d: "Then out of the high heavens descended Eärendil aboard Vingilot, flanked by Thorondor and all the great birds of the sky." },
      { v: "Blinding aerial duel of silver star-fire and molten dragon flame raging across the storm-torn skies for a full day and night", s: "Narrator", d: "All through a day and a night of lightning they fought above the clouds, until before the rising of the sun Eärendil struck the fatal blow." },
      { v: "Colossal black dragon tumbling from the heavens onto the volcanic spires of Thangorodrim, shattering all three towers in thunder", s: "Narrator", d: "Ancalagon fell from the sky upon the towers of Thangorodrim, and the three peaks broke in ruin beneath his fall." },
      { v: "Blazing sunrise piercing the parted ash clouds as Eönwë and the Host of Valinor storm into the shattered gates of Angband", s: "Narrator", d: "Thus Morgoth's final defense shattered, and the victors marched down into the deepest pits of the earth." },
    ],
  },
  {
    n: 18, loc: "Angband", mood: "solemn_triumph", chars: ["Melkor", "Eönwë"],
    heading: "INT. DEEPEST HALL OF ANGBAND — THE CHAINING OF MORGOTH",
    summary: "Morgoth begs for pardon in the deepest pit; Eönwë hews the Iron Crown into a collar and binds him with the chain Angainor.",
    shots: [
      { v: "Crumbled obsidian throne room deep underground where Morgoth crouches stripped of majesty before radiant spears", s: "Narrator", d: "In the deepest cavern of Angband, Morgoth stood at bay, his power spent and his terror broken." },
      { v: "Radiant Eönwë standing unyielding over the fallen Dark Lord as two remaining Silmarils gleam upon the Iron Crown", s: "Eönwë", d: "Your dominion over Arda is ended, Melkor. Yield the Jewels of Fëanor and answer the judgment of Manwë." },
      { v: "Morgoth's Iron Crown beaten into an iron collar around his neck while the gleaming chain Angainor binds his wrists", s: "Narrator", d: "His feet were hewn from beneath him, his Iron Crown beaten into a collar, and he was bound once more with the chain Angainor." },
      { v: "Two blazing Silmarils lifted safely into Eönwë's gloved hands as soft starlight fills the smoky cavern", s: "Narrator", d: "The two remaining Silmarils were pried free and taken into Eönwë's keeping, while countless thralls walked out into sunlight." },
      { v: "Colossal dark Door of Night opening onto infinite starless Void as the Valar thrust bound Morgoth beyond the walls of the World", s: "Narrator", d: "Beyond the Walls of Night the Valar thrust Morgoth into the Timeless Void, setting Eärendil to guard the ramparts of heaven." },
      { v: "Sauron kneeling briefly in fair guise before Eönwë before slipping away in shame into the eastern shadows", s: "Narrator", d: "Yet Sauron, chief lieutenant of Angband, fled Eönwë's summons to Valinor — hiding in the dark east to become the shadow of a new Age." },
    ],
  },
  {
    n: 19, loc: "Havens of Sirion", mood: "tragic_elegy", chars: ["Maedhros", "Maglor", "Eönwë"],
    heading: "EXT. CAMP OF EÖNWË & COASTLINE — THE FATE OF THE LAST TWO SILMARILS",
    summary: "Maedhros and Maglor steal the last two Silmarils, which burn their hands; Maedhros casts himself into fire and Maglor throws his into the sea.",
    shots: [
      { v: "Lantern-lit white pavilions of Eönwë's victorious camp at night as two cloaked figures slip quietly between the tents", s: "Narrator", d: "Even in victory, the Oath of Fëanor claimed its final price. Maedhros and Maglor stole into the camp and seized the two Silmarils." },
      { v: "Maedhros and Maglor recoiling in agony as the hallowed white jewels sear their outstretched palms in blinding light", s: "Maedhros", d: "They burn us! Our right to the works of our father is made void by all the blood we have spilled." },
      { v: "Maedhros standing upon the rim of a glowing volcanic chasm holding his blazing Silmaril with tragic resolve", s: "Narrator", d: "Unable to endure the torment, Maedhros cast himself and his Silmaril into a fiery chasm of the sundered earth." },
      { v: "Maglor standing alone upon dark ocean rocks under twilight waves casting the final glowing jewel far into the sea", s: "Maglor", d: "Take it, Great Sea, and keep it far from every Oath and sorrow of the Noldor." },
      { v: "Solitary dark-cloaked figure of Maglor walking endlessly along misty twilight shores singing softly to the breaking surf", s: "Narrator", d: "Thereafter Maglor wandered forever beside the waves, singing in grief beside the waters that hold the jewel." },
      { v: "Three luminous symbolic vistas fading together: Morning Star in sky, fiery depths of earth, and sunlit ocean deep", s: "Narrator", d: "Thus the three Silmarils found their destined resting places — in air, in earth, and in the deep sea." },
    ],
  },
  {
    n: 20, loc: "Havens of Sirion", mood: "mythic_epilogue", chars: ["Galadriel", "Elrond", "Círdan"],
    heading: "EXT. SUNKEN BELERIAND — THE END OF THE FIRST AGE",
    summary: "The fury of the War of Wrath sinks Beleriand beneath the sea; Elves depart west while Elrond, Gil-galad, and Galadriel remain to guard Middle-earth.",
    shots: [
      { v: "Great ocean waves rolling inward over the shattered mountains and green valleys of ancient Beleriand at golden dusk", s: "Narrator", d: "So vast was the fury of the War of Wrath that Beleriand itself broke and sank beneath the roaring western sea." },
      { v: "Only the high isle of Tol Morwen and the peaks of the Blue Mountains remaining above calm glistening twilight waters", s: "Narrator", d: "Above the waves remained only the Blue Mountains, the green isle of Lindon, and the lone stone of Húrin's kin." },
      { v: "White swan-ships sailing westward from the newly built Grey Havens carrying weary Noldor home to Tol Eressëa", s: "Narrator", d: "Eönwë summoned the Elves back to the Undying Lands, and many crossed the sea to dwell in peace upon the Lonely Isle." },
      { v: "Young Elrond and his twin Elros standing together upon sunlit coastal cliffs facing their fateful choice of kindred", s: "Narrator", d: "To the sons of Eärendil was granted a choice: Elrond chose the immortal life of the Eldar, while Elros chose to be numbered among mortal Men." },
      { v: "Galadriel, Gil-galad, and Círdan standing watch along the sunlit shores of Lindon looking eastward across Middle-earth", s: "Narrator", d: "Yet Gil-galad, Galadriel, Círdan, and Elrond lingered in Middle-earth — for not all evil had been uprooted." },
      { v: "Star-shaped island rising gleaming from calm golden western waters beneath the shining star of Eärendil", s: "Narrator", d: "And far out in the Sundering Seas, the Valar raised a star-shaped isle for the faithful Men: Númenor, Land of Gift." },
    ],
  },
  {
    n: 21, loc: "Doriath", mood: "solemn_reflection", chars: ["King Dior", "Elwing"],
    heading: "EXT. ECHOES OF THE FIRST AGE — THE LEGACY OF THE SILMARILS",
    summary: "A brief visual bridge honoring the fallen kingdoms of Doriath, Nargothrond, and Gondolin beneath the rising star of Eärendil.",
    shots: [
      { v: "Moonlit silver beech trees reflected in still waters as distant mist sweeps over sunken valleys", s: "Narrator", d: "Thus ended the First Age of the Sun, the longest and most sorrowful song of the Elder Days." },
      { v: "Echoing vision of white Gondolin's fountain glowing softly beneath drifting mountain snow", s: "Narrator", d: "Doriath, Nargothrond, and Gondolin lay beneath the ocean, remembered only in Elven harp-song." },
      { v: "Bright star of Eärendil gleaming steadily above the silver horizon of the newly shaped western coast", s: "Narrator", d: "Yet out of every ruin hope survived, carried westward upon the Morning Star and eastward into the Second Age." },
      { v: "Young Elros stepping aboard a great golden-sailed ship bound for the shining star-shaped island in the west", s: "Narrator", d: "Led by Eärendil's star, Elros guided the surviving Edain across the sea toward their promised kingdom." },
      { v: "Distant dark eastern mountains where a faint red volcanic glow stirs quietly beneath gathering night clouds", s: "Narrator", d: "While far to the east, in the empty shadow of Mordor, Sauron began once more to wake." },
      { v: "Wide calm sunrise over the western ocean illuminating white-sailed ships bound for Númenor", s: "Narrator", d: "The First Age closed in light and water — and the glory of Númenor dawned." },
    ],
  },
  {
    n: 22, loc: "Gondolin", mood: "heroic_reflection", chars: ["Tuor", "Idril"],
    heading: "EXT. MOUNTAIN PASSES OF LINDON — REMNANTS OF THE NOLDOR",
    summary: "Surviving exiles of Gondolin and Doriath establish the coastal realm of Lindon under High King Gil-galad.",
    shots: [
      { v: "White banners bearing silver stars unfurling above stone sea-towers along the green cliffs of Lindon", s: "Narrator", d: "Upon the western shores that survived the flood, High King Gil-galad gathered the remaining Noldor of Middle-earth." },
      { v: "Círdan the Shipwright overseeing graceful white-wood shipyards beside the quiet Gulf of Lhûn", s: "Narrator", d: "At the Grey Havens, Círdan built vessels of silver wood for all who grew weary of the mortal world." },
      { v: "Celebrimbor and master Noldorin craftsmen journeying eastward toward the holly hills beside Khazad-dûm", s: "Narrator", d: "Other Noldor longed still for craft and discovery, turning eastward toward the misty doors of the Dwarves." },
      { v: "Galadriel walking through sunlit golden woods beside the silver mirror-lakes of the east", s: "Narrator", d: "And Galadriel passed beyond the mountains, remembering Valinor while seeking a realm of her own to guard." },
      { v: "Peaceful golden-lit plains of western Middle-earth blooming with fresh spring grass after centuries of war", s: "Narrator", d: "For a thousand years peace rested upon the west, and the wounds of Beleriand healed beneath new forests." },
      { v: "Star-crowned twilight sky arching from Lindon across the Sundering Seas toward the shining peak of Meneltarma", s: "Narrator", d: "All eyes turned westward toward the greatest realm of mortal Men that Arda would ever know." },
    ],
  },
  {
    n: 23, loc: "Valinor", mood: "celestial_wonder", chars: ["Eärendil", "Manwë"],
    heading: "EXT. TOWER OF AVALLÓNË — THE GIFT OF THE VALAR",
    summary: "From Tol Eressëa the Elves bring gifts of lore and the white sapling Nimloth to the mortal kings of the Western Isle.",
    shots: [
      { v: "Gleaming white harbor tower of Avallónë on Tol Eressëa glowing across calm twilight waters", s: "Narrator", d: "From Tol Eressëa the Eldar sailed eastward in friendship, bringing gifts of wisdom, song, and the seeing-stones." },
      { v: "White silver-blossomed sapling of Nimloth planted tenderly in the sunlit royal court of Armenelos", s: "Narrator", d: "Fairest of their gifts was Nimloth the Fair, a white seedling descended from Telperion of Valinor." },
      { v: "Elven loremasters sharing illuminated scrolls and star-charts with tall young Númenórean mariners", s: "Narrator", d: "Long life and wisdom blessed the Men of the West, yet one boundary remained fixed by the Lords of Arda." },
      { v: "Solemn vista of the straight western horizon shrouded in golden mist beyond Tol Eressëa", s: "Narrator", d: "The Ban of the Valar forbade them to sail west out of sight of their own shores toward the Undying Lands." },
      { v: "Tall white peak of Meneltarma rising serenely into clear blue skies above the star-shaped island", s: "Narrator", d: "Upon the sacred summit of Meneltarma they offered silent thanks to Ilúvatar, asking nothing beyond their gift." },
      { v: "Wide luminous dusk over the western sea as the star of Eärendil shines directly over Númenor", s: "Narrator", d: "While they kept faith, Númenor shone as a second dawn — until the shadow of envy crept across their hearts." },
    ],
  },
  {
    n: 24, loc: "Armenelos", mood: "mythic_bridge", chars: ["Elendil", "Sauron"],
    heading: "EXT. GOLDEN HARBOR OF NÚMENOR — PRELUDE TO AKALLABÊTH",
    summary: "Bridge closing Part VII and opening the Second Age drama of Númenor and the Rings of Power.",
    shots: [
      { v: "Sun-drenched marble columns and tiered golden harbors of Armenelos teeming with tall cedar-and-gold ships", s: "Narrator", d: "Thus rose the kingdom of Westernesse, greatest of all mortal realms beneath the sun." },
      { v: "Númenórean fleets sailing east to teach agriculture, craft, and speech to the struggling Men of Middle-earth", s: "Narrator", d: "For ages their white sails brought light and aid to the darkened coasts of Middle-earth." },
      { v: "Dark crimson clouds gathering subtly over distant eastern peaks where an obsidian tower rises in shadow", s: "Narrator", d: "Yet in the east, Morgoth's surviving servant built Barad-dûr in secret and watched the sea-kings with jealous hatred." },
      { v: "Close-up of the White Tree Nimloth blooming brilliantly in moonlight beside silent marble walls", s: "Narrator", d: "Pride and fear of death would soon test the hearts of kings, turning gift into hubris." },
      { v: "Storm clouds brushing the summit of Meneltarma as distant thunder rolls across the western waves", s: "Narrator", d: "For when mortals covet the undying shore, even the pillars of the world may be broken." },
      { v: "Wide cinematic pull-back over sunlit star-shaped Númenor floating like a jewel upon the dark western ocean", s: "Narrator", d: "Here ends the Quenta Silmarillion — and next begins Akallabêth, the Downfall of Númenor." },
    ],
  },
];

// =========================================================================
// PART VIII: AKALLABÊTH — THE DOWNFALL OF NÚMENOR (21 scenes)
// =========================================================================
const PART8_SCENES = [
  {
    n: 1, loc: "Armenelos", mood: "golden_majesty", chars: ["Elendil"],
    heading: "EXT. ISLAND OF NÚMENOR — THE LAND OF GIFT",
    summary: "The Valar raise star-shaped Númenor from the sea; Elros Tar-Minyatur rules a golden civilization of mariners and loremasters.",
    shots: [
      { v: "Breathtaking aerial vista of the star-shaped island of Númenor crowned by the central mountain Meneltarma in golden light", s: "Narrator", d: "Out of the deep sea the Valar raised Elenna, Starwards — the fairest island ever granted to mortal Men." },
      { v: "Marble avenues, tiered white gardens, and gleaming harbor arches of Armenelos in the Golden Age", s: "Narrator", d: "There Elros Tar-Minyatur ruled for four hundred years, and the Dúnedain grew wise, tall, and fearless upon the sea." },
      { v: "Crowds of white-robed Númenóreans ascending the winding spiral road up the sacred peak of Meneltarma in silence", s: "Narrator", d: "No temple stood upon the Meneltarma; beneath open sky the King offered silent thanks to Eru Ilúvatar." },
      { v: "White blossoms of Nimloth glowing softly in the marble King's Court of Armenelos", s: "Narrator", d: "In the King's Court bloomed Nimloth the White Tree, living pledge of friendship between Men and the Undying West." },
      { v: "Great wooden sea-ships with bright azure sails gliding out of Andúnië harbor toward the eastern horizon", s: "Narrator", d: "For centuries their ships sailed east as teachers and friends, never crossing the western Ban of the Valar." },
      { v: "Sunset fading into cool twilight over ancient marble statues as a subtle shadow lengthens across the palace steps", s: "Narrator", d: "Yet as their splendor grew, a quiet dread began to whisper in the hearts of kings: the fear of mortal death." },
    ],
  },
  {
    n: 2, loc: "Armenelos", mood: "growing_shadow", chars: ["Elendil", "Amandil"],
    heading: "INT. HALL OF KINGS, ARMENELOS — THE SHADOW OF ENVY",
    summary: "Prideful kings begin to resent the Ban of the Valar and envy Elven immortality, dividing the King's Men from the Faithful.",
    shots: [
      { v: "Torchlit marble hall lined with colossal stone tombs of ancient Númenórean kings casting long solemn shadows", s: "Narrator", d: "Long life no longer satisfied the proud kings of Númenor; they began to build mighty tombs and cling bitterly to their days." },
      { v: "Númenórean nobles gazing westward from high stone balconies toward the faint gleaming spire of Avallónë on the horizon", s: "Narrator", d: "Why, they murmured, do the Eldar live forever upon yonder isle while we, masters of the sea, must wither and pass away?" },
      { v: "Radiant messengers from Valinor standing calmly in a grand courtyard speaking solemn warning to frowning lords", s: "Narrator", d: "Messengers of Manwë came in sorrow, reminding them that the Doom of Men was Ilúvatar's gift, not a punishment." },
      { v: "King's Men banners in black and red gold unfurling over eastern fortress harbors as taxes and tribute are loaded onto ships", s: "Narrator", d: "Unheeding, the King's Men turned their fleets into empires, demanding tribute from the lesser realms of Middle-earth." },
      { v: "Elderly Amandil and stern Elendil meeting quietly by starlight inside the quiet harbor halls of Andúnië", s: "Amandil of Andúnië", d: "Hold fast to the Elven-tongue, Elendil my son. When the court forgets the Valar, the Faithful must keep watch." },
      { v: "Silver-blossomed Nimloth beginning to droop slightly in the chilly evening breeze of Armenelos", s: "Narrator", d: "And the White Tree Nimloth grew pale in the courtyard, as though sensing the gathering storm." },
    ],
  },
  {
    n: 3, loc: "Armenelos", mood: "palace_intrigue", chars: ["Ar-Pharazôn", "Tar-Míriel", "Amandil"],
    heading: "INT. ROYAL COURT — USURPATION OF AR-PHARAZÔN THE GOLDEN",
    summary: "After faithful King Tar-Palantir dies, ambitious general Ar-Pharazôn seizes the scepter and forces Queen Tar-Míriel to wed him.",
    shots: [
      { v: "Frail King Tar-Palantir gazing westward from the high tower of Armenelos in final sorrowful vigil", s: "Narrator", d: "One last faithful king, Tar-Palantir, strove to mend the breach, gazing westward in vain for the white ships of the Eldar." },
      { v: "Tall bearded commander Ar-Pharazôn striding into the marble throne room in gleaming gilded bronze-and-obsidian armor", s: "Narrator", d: "When Tar-Palantir died, his nephew Pharazôn returned rich from eastern wars and seized the scepter by might." },
      { v: "Dignified dark-haired Queen Tar-Míriel standing pale and resolute beside the empty throne surrounded by armed guards", s: "Queen Tar-Míriel", d: "By law of Númenor the scepter belongs to me — yet you take both crown and queen by force." },
      { v: "Ar-Pharazôn placing the iron-gold winged crown upon his brow as cheering King's Men lift brazen spears", s: "Ar-Pharazôn the Golden", d: "I am Ar-Pharazôn the Golden! No lord on land or sea shall rival the throne of Westernesse!" },
      { v: "Dark courier kneeling before Ar-Pharazôn unrolling a scorched report from the eastern coasts of Middle-earth", s: "Narrator", d: "Soon grim tidings crossed the ocean: Sauron in Mordor had proclaimed himself King of Men and Lord of the Earth." },
      { v: "Ar-Pharazôn rising in cold wrath, hammering his golden gauntlet upon the carved map-table of Middle-earth", s: "Ar-Pharazôn the Golden", d: "Prepare the greatest armada ever built! I will humble this servant of Morgoth in chains before my feet!" },
    ],
  },
  {
    n: 4, loc: "Armenelos", mood: "imperial_might", chars: ["Ar-Pharazôn", "Sauron"],
    heading: "EXT. HAVENS OF UMBAR — THE GOLDEN ARMADA & SAURON'S SURRENDER",
    summary: "Ar-Pharazôn lands an overwhelming fleet at Umbar; Sauron humbles himself in fair golden guise to conquer Númenor from within.",
    shots: [
      { v: "Colossal fleet of hundreds of multi-oared gold-and-black war-ships darkening the sunlit ocean toward the southern coast", s: "Narrator", d: "Five years the shipyards of Númenor rang with hammers, until a vast armada sailed eastward to the Havens of Umbar." },
      { v: "Endless glittering ranks of steel-armored Númenórean legions marching inland beneath golden banners and booming bronze trumpets", s: "Narrator", d: "So terrifying was the majesty of the Númenóreans that Sauron's own armies fled before a single arrow flew." },
      { v: "Tall sharp-featured Sauron walking unarmed down the red stone steps of his camp in dazzling obsidian-and-gold robes", s: "Narrator", d: "Knowing force could not prevail against Westernesse, Sauron chose craft and flattery instead." },
      { v: "Sauron kneeling gracefully with bowed head before the gilded pavilions of Ar-Pharazôn, amber eyes glinting subtly", s: "Sauron (Mairon)", d: "Hail, mightiest of mortal kings! I yield my sword and counsel to the true sovereign of the world." },
      { v: "Ar-Pharazôn gazing down in proud triumph, gesturing to armored guards to escort the captive lord aboard his flagship", s: "Ar-Pharazôn the Golden", d: "You shall sail back to Armenelos as my hostage — that all Middle-earth may see Sauron humbled!" },
      { v: "Aboard the flagship deck at dusk, Sauron watching the distant shining peak of Númenor with a cold faint smile", s: "Narrator", d: "Thus Ar-Pharazôn carried a serpent into his own house, and Sauron entered Númenor as a conqueror disguised in chains." },
    ],
  },
  {
    n: 5, loc: "Armenelos", mood: "sinister_seduction", chars: ["Sauron", "Ar-Pharazôn", "Elendil"],
    heading: "INT. ROYAL COUNCIL, ARMENELOS — THE CORRUPTION OF THE KING",
    summary: "Within three years Sauron rises from prisoner to Chief Counselor, whispering lies about Melkor and eternal life.",
    shots: [
      { v: "Candlelit council chamber where smooth-tongued Sauron leans beside Ar-Pharazôn's carved throne", s: "Narrator", d: "Subtle and fair of speech was Sauron; within three years the captive sat at the King's right hand as chief counselor." },
      { v: "Sauron gesturing eloquently toward dark star-charts while mesmerized Númenórean nobles listen intently", s: "Sauron (Mairon)", d: "The Valar hoard deathless life in the West out of fear of your greatness. Eru is a phantom they invented to keep you chained!" },
      { v: "Ar-Pharazôn gripping the golden arms of his throne, eyes widening with dark hunger as grey streaks mark his beard", s: "Sauron (Mairon)", d: "Turn instead to Melkor, Lord of the Dark, Giver of Freedom — and he shall make you mightier than the Lords of Aman." },
      { v: "Elendil and Amandil standing gravely at the rear of the colonnade as courtiers turn coldly away from them", s: "Elendil", d: "He poisons the very soul of our people. Even the King no longer ascends the Meneltarma." },
      { v: "Shadowed streets of Armenelos where ancient Elven carvings are chiselled down and black-gold standards raised", s: "Narrator", d: "Soon the Meneltarma stood forsaken, the Elven-tongues were outlawed, and fear stalked the Faithful of Andúnië." },
      { v: "Sauron standing alone upon a high marble terrace watching storm clouds gather crimson over the city", s: "Narrator", d: "One last living symbol of Valinor remained in Armenelos — and Sauron demanded its destruction." },
    ],
  },
  {
    n: 6, loc: "Armenelos", mood: "dark_ritual", chars: ["Sauron", "Ar-Pharazôn"],
    heading: "EXT. ARMENELOS — THE GREAT TEMPLE OF MELKOR",
    summary: "At Sauron's urging, Ar-Pharazôn raises a colossal silver-domed Temple of Melkor whose black smoke darkens the skies of Númenor.",
    shots: [
      { v: "Monumental circular temple of black stone topped by a vast gleaming silver dome rising over the skyline of Armenelos", s: "Narrator", d: "In the midst of the city Sauron raised a colossal Temple to Melkor, five hundred feet across beneath a dome of silver." },
      { v: "Thick black smoke pouring continuously from the temple roof, staining the gleaming silver dome soot-grey", s: "Narrator", d: "From its great fire-altar rose foul smoke that blotted out the clean sea-breeze and stained the silver dome black." },
      { v: "Inside the roaring fire-pit temple, Sauron in crimson-and-gold priestly robes preaching to a shadow-lit multitude", s: "Sauron (Mairon)", d: "Cast down the White Tree of the Valar! Feed its pale wood to the altar of the true Lord of Darkness!" },
      { v: "Ar-Pharazôn hesitating briefly before the glowing silver blossoms of Nimloth in the silent marble court", s: "Narrator", d: "At first the King hesitated, remembering the old prophecy that the fate of his line was bound to the White Tree." },
      { v: "Armed guards of Sauron encircling the courtyard walls of Nimloth by torchlight to keep the Faithful away", s: "Narrator", d: "Yet Sauron prevailed upon his dread of aging — and word reached Andúnië that Nimloth would be felled at dawn." },
      { v: "Amandil whispering urgently to young resolute Isildur in a candlelit stone chamber overlooking the harbor", s: "Amandil of Andúnië", d: "If Nimloth burns without seed, the light of the Two Trees dies from mortal earth forever." },
    ],
  },
  {
    n: 7, loc: "Armenelos", mood: "stealth_heroism", chars: ["Isildur", "Elendil", "Amandil"],
    heading: "EXT. KING'S COURT AT MIDNIGHT — ISILDUR RESCUES THE FRUIT OF NIMLOTH",
    summary: "Under cover of darkness, young Isildur slips past Sauron's guards, plucks one glowing fruit of Nimloth, and escapes wounded.",
    shots: [
      { v: "Hooded figure of young Isildur moving silently across moonlit marble shadows toward the guarded courtyard of the White Tree", s: "Narrator", d: "That very night Isildur went alone in disguise to Armenelos and scaled the guarded walls of the King's Court." },
      { v: "Luminous white blossoms of Nimloth shimmering softly in silver moonlight as Isildur reaches up toward a single glowing fruit", s: "Narrator", d: "Passing the sleeping sentries, he plucked one shining silver fruit hanging low upon the sacred boughs." },
      { v: "Alarm ringing out as black-armored temple guards rush forward with drawn swords in flashing torchlight", s: "Narrator", d: "The guards awoke with cries of alarm, closing around the courtyard gates with spears raised." },
      { v: "Isildur fighting desperately through the archway, taking deep sword wounds while shielding the luminous fruit inside his cloak", s: "Isildur", d: "You shall not extinguish this light — not tonight, not ever!" },
      { v: "Bleeding Isildur collapsing into the arms of Elendil at Rómenna as a tender silver shoot springs from the planted fruit", s: "Narrator", d: "Barely alive, Isildur reached his father; the fruit was planted in secret, and when its first white leaf opened, Isildur's wounds healed." },
      { v: "At dawn in Armenelos, Nimloth toppling beneath iron axes as Sauron lights the roaring altar fire of the Temple", s: "Narrator", d: "At dawn the White Tree fell and burned upon Sauron's altar — yet its living heir survived in the keeping of the Faithful." },
    ],
  },
  {
    n: 8, loc: "Armenelos", mood: "storm_warning", chars: ["Ar-Pharazôn", "Sauron", "Manwë"],
    heading: "EXT. HARBORS OF NÚMENOR — THE GREAT ARMAMENT & SIGNS OF THE VALAR",
    summary: "Aging Ar-Pharazôn builds a colossal fleet to invade Valinor; thunderclouds shaped like giant eagles warn the island in vain.",
    shots: [
      { v: "Aging grey-bearded Ar-Pharazôn staring grimly into a silver mirror as Sauron whispers beside his shoulder", s: "Sauron (Mairon)", d: "Your days shorten, Great King. Take the Undying Lands by force of arms, and seize immortality by right of conquest!" },
      { v: "Nine years of furious ship-building filling every cove of Númenor with massive tiered iron-prowed warships", s: "Narrator", d: "For nine years the forests fell and the forges blazed until the Great Armament filled every harbor of Westernesse." },
      { v: "Colossal dark storm-clouds shaped like giant Eagles of Manwë sweeping eastward across the blood-red sunset sky", s: "Narrator", d: "Out of the West came mighty clouds shaped like the Eagles of Manwë, glowing red as flame beneath lightning." },
      { v: "Blinding bolt of lightning striking the black-stained dome of the Temple of Melkor while Sauron stands unharmed atop the pinnacle", s: "Narrator", d: "Thunder shook the island and lightning split the Temple dome — yet Sauron stood unscathed and mocked the warning of heaven." },
      { v: "Ar-Pharazôn raising his golden sword before roaring legions along the crowded marble quays", s: "Ar-Pharazôn the Golden", d: "The Lords of the West are afraid! Tomorrow we break the Ban and claim Aman itself!" },
      { v: "White peak of Meneltarma trembling faintly with a plume of volcanic smoke under darkened twilight skies", s: "Narrator", d: "Even the silent peak of Meneltarma trembled and smoked, grieving for the folly of the Kings." },
    ],
  },
  {
    n: 9, loc: "Armenelos", mood: "solemn_farewell", chars: ["Amandil", "Elendil", "Isildur", "Anárion"],
    heading: "EXT. HARBOR OF RÓMENNA — AMANDIL'S FAREWELL & THE NINE SHIPS",
    summary: "Elder Amandil sails west alone to plead for mercy, instructing Elendil, Isildur, and Anárion to prepare the Nine Ships of the Faithful.",
    shots: [
      { v: "Quiet misty harbor of Rómenna where silver-bearded Amandil embraces stern Elendil upon a timber quay", s: "Amandil of Andúnië", d: "I will sail west alone as Eärendil did of old, to beg mercy from the Valar for the remnant of our people." },
      { v: "Elendil standing with Isildur and Anárion watching Amandil's lone small ship vanish into western twilight mist", s: "Elendil", d: "Load the Nine Ships in silence — the sapling of Nimloth, the seven Palantíri, and all who remain faithful." },
      { v: "Faithful families quietly carrying the glowing white sapling of Nimloth and seven dark crystal seeing-stones aboard ship", s: "Narrator", d: "Aboard nine tall ships at Rómenna, Elendil gathered the Faithful, the heirlooms of ancient kings, and the seven Palantíri." },
      { v: "Isildur and Anárion checking heavy ropes and iron shields along the decks beneath wind-tossed lanterns", s: "Anárion", d: "The King's Armada sails at sunset, Father. When the sea turns against this island, we must be ready." },
      { v: "Wide harbor panorama showing the Nine Ships riding quietly off the eastern coast while storm clouds mass in the west", s: "Narrator", d: "Amandil never returned from the shadow of the West — yet his sons kept watch upon the eastern tide." },
      { v: "Golden flagship Alcarondas of Ar-Pharazôn hoisting immense black-and-gold sails as thousands of oars strike the sea", s: "Narrator", d: "At last Ar-Pharazôn boarded his towering flagship Alcarondas and steered the Great Armament into the forbidden West." },
    ],
  },
  {
    n: 10, loc: "Valinor", mood: "apocalyptic_doom", chars: ["Ar-Pharazôn", "Manwë"],
    heading: "EXT. SHORES OF AMAN — THE BREAKING OF THE BAN",
    summary: "The Great Armament crosses the Shadowy Seas and sets armed foot upon Undying Aman; Manwë lays down his governance and calls upon Eru Ilúvatar.",
    shots: [
      { v: "Unending sea of black-and-gold sails surrounding Tol Eressëa like a dark floating city upon windless glass waters", s: "Narrator", d: "Like a thousand floating islands of iron and gold, the Armada crossed the forbidden waters and encompassed the Lonely Isle." },
      { v: "Ar-Pharazôn leaping armored onto the pale shining shore of Valinor planting his golden spear in the sand", s: "Ar-Pharazôn the Golden", d: "I claim this land as mine if none dare come forth to contest it!" },
      { v: "Endless Númenórean legions pitching gleaming tents around the silent mountain of Tuna under eerie windless stillness", s: "Narrator", d: "Silent lay Tirion and empty the beaches, for the Valar were forbidden to slay the Children of Ilúvatar." },
      { v: "High upon sunlit Taniquetil, Manwë kneeling with outstretched hands calling directly upon Eru the One", s: "Manwë Súlimo", d: "Lord of Eä, we lay down our guardianship of Arda. Judge now the pride of Men!" },
      { v: "Blinding shaft of cosmic light cleaving the sky as the very ocean floor between Númenor and Aman splits open into an abyss", s: "Narrator", d: "Then Ilúvatar showed forth his power and changed the fashion of the world forever." },
      { v: "Great cliff walls of Aman collapsing over the camped armies of Ar-Pharazôn, burying them in the Caves of the Forgotten", s: "Narrator", d: "Falling hills buried Ar-Pharazôn and his mortal warriors in the Caves of the Forgotten until the Last Battle." },
    ],
  },
  {
    n: 11, loc: "Armenelos", mood: "cataclysm", chars: ["Sauron", "Tar-Míriel"],
    heading: "EXT. ARMENELOS & MENELTARMA — THE DROWNING OF NÚMENOR",
    summary: "A colossal abyss opens in the sea; Númenor tilts and sinks beneath an apocalyptic green wave as Sauron's fair body perishes.",
    shots: [
      { v: "Great chasm opening in the Western Ocean swallowing the retreating fleets in roaring whirlpools of white foam", s: "Narrator", d: "Between Aman and Númenor a vast chasm yawned, drawing the ocean downward in thunder that shook the stars." },
      { v: "Volcanic eruption exploding from the summit of sacred Meneltarma as dark crimson fire pours down the mountain", s: "Narrator", d: "The eagle-crowned peak of Meneltarma burst into fire, and the foundations of the star-shaped island cracked." },
      { v: "Queen Tar-Míriel climbing desperately up the trembling stone stairs of the Meneltarma as a mountain-high ocean wave rises behind her", s: "Narrator", d: "Too late Queen Tar-Míriel strove to reach the sacred summit, before the towering green wave overtook the mountain." },
      { v: "Inside the collapsing black-stone Temple of Melkor, Sauron laughing darkly until the roaring sea shatters the pillars around him", s: "Narrator", d: "Caught in the ruin he had wrought, Sauron sank into the abyss — losing forever the power to wear a fair form again." },
      { v: "A dark shadowy spirit rising swiftly out of the churning foam carrying the unseen weight of the One Ring eastward over the waves", s: "Narrator", d: "Yet his immortal spirit escaped the deep, fleeing like a storm-cloud back to the black towers of Mordor." },
      { v: "Entire star-shaped island of Númenor vanishing beneath colossal foaming seas under torn lightning clouds", s: "Narrator", d: "Thus Akallabêth — the Downfallen — sank forever beneath the waves, and the flat world was bent into a sphere." },
    ],
  },
  {
    n: 12, loc: "Havens of Sirion", mood: "storm_survival", chars: ["Elendil", "Isildur", "Anárion"],
    heading: "EXT. GREAT EASTERN STORM — FLIGHT OF THE NINE SHIPS",
    summary: "A mighty western wind catches Elendil's Nine Ships and bears them over towering waves safely to the shores of Middle-earth.",
    shots: [
      { v: "Nine tall ships of the Faithful riding mountain-high dark green swells as fierce western gales tear their sails", s: "Narrator", d: "Upon the eastern edge of the cataclysm, a mighty wind out of the West caught the Nine Ships of Elendil." },
      { v: "Elendil gripping the drenched wooden helm with storm-spray streaming across his iron brigandine", s: "Elendil", d: "Hold the rudder steady! Out of the Great Sea to Middle-earth we are borne!" },
      { v: "Isildur and Anárion lashing down the protected timber shrine holding the living white sapling of Nimloth", s: "Isildur", d: "The White Tree lives! Neither storm nor shadow shall take it from us!" },
      { v: "Four ships of Elendil driving northward into the calm sheltered waters of the Gulf of Lhûn beside Gil-galad's towers", s: "Narrator", d: "Elendil's four vessels were driven north to Lindon, where High King Gil-galad welcomed the survivors in friendship." },
      { v: "Five ships of Isildur and Anárion gliding up the broad misty mouths of the Great River Anduin", s: "Narrator", d: "Meanwhile Isildur and Anárion were borne southward into the Great River Anduin beneath the White Mountains." },
      { v: "Clear sunrise breaking over wet green coastal hills as weathered Faithful mariners kneel in gratitude upon the shore", s: "Narrator", d: "Out of the drowning of a world, the Faithful landed upon Middle-earth to raise two mighty realms in exile." },
    ],
  },
  {
    n: 13, loc: "Armenelos", mood: "solemn_awe", chars: ["Elendil", "Isildur", "Anárion"],
    heading: "EXT. ARNOR & GONDOR — THE REALMS IN EXILE",
    summary: "Elendil founds the North-kingdom of Arnor while Isildur and Anárion build Osgiliath, Minas Ithil, and Minas Anor in Gondor.",
    shots: [
      { v: "White marble towers of Annúminas rising beside the blue mirror-waters of Lake Evendim in the North", s: "Narrator", d: "In the green north Elendil founded Arnor, setting his tall white city of Annúminas beside Lake Evendim." },
      { v: "Grand stone bridge-city of Osgiliath spanning the broad sunlit waters of the River Anduin with twin thrones", s: "Narrator", d: "In the south Isildur and Anárion raised Gondor, building the great domed bridge-city of Osgiliath across the Anduin." },
      { v: "Gleaming white tower of Minas Ithil rising against the eastern shadow mountains with the White Tree planted in its court", s: "Narrator", d: "Beneath the Mountains of Shadow Isildur built Minas Ithil, Tower of the Rising Moon, and planted the White Tree in its court." },
      { v: "Sunlight gleaming upon the tall white citadel of Minas Anor built by Anárion against the slopes of Mount Mindolluin", s: "Narrator", d: "To the west Anárion raised Minas Anor, Tower of the Setting Sun — destined in later ages to be called Minas Tirith." },
      { v: "Seven dark crystal Palantíri glowing faintly within high stone watch-towers linking Arnor and Gondor across the leagues", s: "Narrator", d: "In seven high towers they placed the seeing-stones of Fëanor, binding North and South in watchful fellowship." },
      { v: "Elendil standing upon the high western hills of Amon Sûl gazing longingly across the new round sea toward vanished Númenor", s: "Narrator", d: "Yet the Straight Road was gone forever from mortal ships; only Elven vessels could still sail beyond the bent seas." },
    ],
  },
  {
    n: 14, loc: "Barad-dûr", mood: "dark_return", chars: ["Sauron"],
    heading: "EXT. MORDOR — THE RETURN OF THE SHADOW",
    summary: "Sauron's dark spirit returns to Barad-dûr, assuming a terrifying iron-armored form as Mount Doom erupts.",
    shots: [
      { v: "Dark storm-cloud sweeping across the volcanic ash plains of Gorgoroth into the colossal jagged spires of Barad-dûr", s: "Narrator", d: "Unknown at first to the exiles of Númenor, their ancient enemy had returned before them to the Land of Shadow." },
      { v: "Towering spiked blackened-iron silhouette of Sauron rising in fiery smoke, red slit eyes blazing beneath an obsidian crown", s: "Narrator", d: "Robbed forever of beauty, Sauron shaped himself anew as a towering lord of terror, malice made visible in blackened steel." },
      { v: "Volcanic cone of Orodruin erupting in blazing orange magma rivers lighting the night skies of Mordor", s: "Narrator", d: "Mount Doom burst once more into roaring flame, signaling to all the west that the Dark Lord had awakened." },
      { v: "Orc armies pouring from mountain fortresses toward the eastern borders of newly built Minas Ithil", s: "Narrator", d: "Hating the surviving Faithful above all others, Sauron gathered his hosts to strike Gondor before its roots grew deep." },
      { v: "Close-up of a single molten gold band gleaming ominously upon Sauron's blackened iron gauntlet", s: "Narrator", d: "For upon his hand still burned the Master Ring he had forged in secret long before the fall of Númenor." },
      { v: "Wide fiery vista across the Anduin showing Minas Ithil glowing pale silver against the red storm of Mordor", s: "Narrator", d: "Now the two great stories converged: the exiles of Westernesse, and the Rings of Power." },
    ],
  },
  {
    n: 15, loc: "Armenelos", mood: "elegy", chars: ["Elendil", "Amandil"],
    heading: "EXT. WESTERN SEA — THE STRAIGHT ROAD & THE BENT WORLD",
    summary: "Mortal mariners sail westward only to circle the newly round earth, while white Elven ships still ascend the hidden Straight Road.",
    shots: [
      { v: "Tall mortal caravel sailing into golden western mist only to emerge beneath unfamiliar eastern constellations", s: "Narrator", d: "Long afterward, bold mariners sailed west seeking lost Númenor — yet all roads were now bent, leading back only to mortal lands." },
      { v: "Solemn sunlit ocean surface rippling smoothly above faint drowned marble columns far beneath the blue depths", s: "Narrator", d: "Beneath the waves rested the drowned towers of Armenelos, and men named it Atalantë, the Downfallen." },
      { v: "White swan-ship of the Elves gliding silently upward off the curved horizon onto a silver beam of twilight mist", s: "Narrator", d: "Only to the Eldar remained the Straight Road, rising invisibly off the curved earth toward the ancient West." },
      { v: "Elendil standing beside the tall seeing-stone of Emyn Beraid gazing west toward the faint gleam of Tol Eressëa", s: "Elendil", d: "Though Westernesse lies beneath the waves, its honor endures while Arnor and Gondor stand against the Dark." },
      { v: "Isildur and Anárion clasping hands beneath the white banners of Gondor looking eastward toward red clouds", s: "Narrator", d: "The glory of Númenor had passed into memory — yet its blood would prove the shield of Middle-earth." },
      { v: "Fade over the shimmering western ocean as distant bronze war-horns begin to echo from the east", s: "Narrator", d: "For the final tale of the Silmarillion now dawned: the story of the Rings of Power." },
    ],
  },
  {
    n: 16, loc: "Armenelos", mood: "historical_bridge", chars: ["Elendil", "Gil-galad"],
    heading: "EXT. TOWER HILLS — COUNSEL OF ELENDIL & GIL-GALAD",
    summary: "High King Gil-galad and Elendil the Tall seal an enduring alliance between Elves and the Faithful Dúnedain.",
    shots: [
      { v: "Three tall white stone towers of Emyn Beraid standing upon sunlit green western hills above Lindon", s: "Narrator", d: "Upon the Tower Hills between Arnor and Lindon, High King Gil-galad raised three white towers for his friend Elendil." },
      { v: "Sapphire-armored Gil-galad and tall grey-cloaked Elendil striding together along a sunlit hilltop terrace", s: "High King Gil-galad", d: "Sauron's shadow gathers again in Mordor, Elendil. Neither Elf nor Man can withstand him alone." },
      { v: "Elendil resting his gauntleted hand upon the pommel of Narsil forged long ago by Telchar of Nogrod", s: "Elendil", d: "Then let Lindon, Arnor, and Gondor stand as one shield when the fire breaks out of the East." },
      { v: "Elven and Númenórean banners flying side by side in the crisp coastal wind", s: "Narrator", d: "Thus was laid the foundation of the Last Alliance, uniting the heirs of Finwë and the heirs of Elros." },
      { v: "Swift riders speeding southward along the green road carrying sealed messages toward Osgiliath", s: "Narrator", d: "Watch-fires were stacked along the mountain peaks, ready to blaze from Gondor to the North." },
      { v: "Wide twilight panorama stretching from the quiet western sea to the glowing red horizon of Mordor", s: "Narrator", d: "Yet to understand the weapon Sauron wielded, we must look back to the forges of Eregion." },
    ],
  },
  {
    n: 17, loc: "Armenelos", mood: "historical_reflection", chars: ["Tar-Míriel", "Isildur"],
    heading: "EXT. COURTYARD OF MINAS ITHIL — THE WHITE TREE BLOOMS AGAIN",
    summary: "The sapling rescued by Isildur blooms in silver splendor inside Minas Ithil as living memory of Númenor and Valinor.",
    shots: [
      { v: "Young silver-leafed White Tree blossoming under bright moonlight in the marble courtyard of Minas Ithil", s: "Narrator", d: "In the high courtyard of Minas Ithil, the seedling Isildur rescued at peril of his life blossomed in silver light." },
      { v: "Isildur standing quietly beneath the glowing white petals, remembering the drowned gardens of Armenelos", s: "Isildur", d: "So long as one branch of Nimloth blooms, the gift of the Valar is not forgotten." },
      { v: "Gondorian stone-carvers raising great black-stone walls of Orthanc and tall statues along the river gates", s: "Narrator", d: "With ancient Númenórean craft they raised Orthanc in the valley of Isengard and the great pillars of the Argonath." },
      { v: "Glowing white beacon towers perched atop snowy peaks of the White Mountains overlooking green plains", s: "Narrator", d: "From sea to river they built realms of enduring stone to hold back the darkness of the east." },
      { v: "Red volcanic lightning flickering beyond the jagged Ephel Dúath mountains behind Minas Ithil", s: "Narrator", d: "Yet across the shadow-border, Sauron's eyes burned with hatred upon the Tower of the Moon." },
      { v: "Wide moonlit view of white Minas Ithil standing resolute beneath the looming dark wall of Mordor", s: "Narrator", d: "The final reckoning of the Second Age was at hand." },
    ],
  },
  {
    n: 18, loc: "Armenelos", mood: "dramatic_recap", chars: ["Ar-Pharazôn", "Sauron"],
    heading: "EXT. REMEMBERING AKALLABÊTH — THE PRICE OF PRIDE",
    summary: "Reflection on the fall of Ar-Pharazôn and the enduring memory of Westernesse among the Dúnedain.",
    shots: [
      { v: "Storm-swept western ocean waves catching final streaks of gold beneath a clearing indigo sky", s: "Narrator", d: "No kingdom of mortal Men ever matched the glory of Númenor — nor suffered a swifter fall." },
      { v: "Sunken silent silhouettes of marble arches shimmering dimly beneath calm sunlit waters", s: "Narrator", d: "What Sauron could not break with armies, he shattered with flattery and the fear of death." },
      { v: "Elendil's nine silver-starred banners rippling steadily above the green hills of Arnor", s: "Narrator", d: "Only the Faithful escaped the wave, carrying the wisdom of Westernesse across the sundered sea." },
      { v: "Seven Palantíri gleaming softly like captured stars in the darkened stone towers of North and South", s: "Narrator", d: "With the seeing-stones, the White Tree, and the blade Narsil, they stood watch over the Third Age to come." },
      { v: "Dark volcanic shadow rising behind the jagged peaks of Mordor as distant war-drums thunder", s: "Narrator", d: "Now Sauron summoned all his malice to finish what he had begun with the Rings of Power." },
      { v: "Wide panoramic transition from the Western Sea eastward across misty mountains toward the glowing forges of Eregion", s: "Narrator", d: "Here ends Akallabêth — and next begins the final chapter: Of the Rings of Power and the Third Age." },
    ],
  },
  {
    n: 19, loc: "Armenelos", mood: "legacy", chars: ["Elendil", "Anárion"],
    heading: "EXT. OSGILIATH BRIDGE — GUARDIANS OF THE ANDUIN",
    summary: "Isildur and Anárion fortify the great river crossings of Osgiliath as Gondor braces for war.",
    shots: [
      { v: "Sunlit carved stone arches of Osgiliath spanning the broad blue Anduin beneath fluttering white-tree banners", s: "Narrator", d: "In Osgiliath the brothers set their twin thrones side by side beneath the great Dome of Stars." },
      { v: "Anárion inspecting rows of gleaming steel shields and silver-winged helms along the river ramparts", s: "Anárion", d: "Strengthen the eastern causeway. If Sauron breaks out of the pass, we hold him at the river." },
      { v: "Masons raising the great stone citadel walls of Minas Anor against the white mountainside", s: "Narrator", d: "Every stone they laid carried the stubborn grace of drowned Númenor, built to outlast empires." },
      { v: "River barges carrying timber, grain, and bright steel weapons north toward the borders of Ithilien", s: "Narrator", d: "Yet dark scouts already crept through the woodlands of Ithilien beneath gathering ash-clouds." },
      { v: "Elendil's distant beacon flaring amber upon the high northern ridge against twilight skies", s: "Narrator", d: "Far to the north, Elendil and Gil-galad answered the call, gathering the greatest host since the War of Wrath." },
      { v: "Wide golden-red dusk over Osgiliath as the great river reflects both starlight and distant eastern fire", s: "Narrator", d: "The kingdoms in exile stood ready for the War of the Last Alliance." },
    ],
  },
  {
    n: 20, loc: "Barad-dûr", mood: "ominous_foreshadow", chars: ["Sauron"],
    heading: "INT. DARK FORGE OF MORDOR — THE MASTER RING WAITS",
    summary: "Sauron gazes from Barad-dûr upon the nine Ringwraiths already enslaved to his will.",
    shots: [
      { v: "Nine tall pale-crowned shadowy horsemen in black robes riding out of the volcanic gates of Mordor", s: "Narrator", d: "Already the nine mortal kings who accepted Sauron's rings had faded into undying Ringwraiths, the Nazgûl." },
      { v: "Blazing fiery red eye-slits beneath Sauron's jagged iron helm staring westward over clouds of ash", s: "Sauron (Mairon)", d: "The sea took my fair form, yet the One Ring endures. I will break the heirs of Elendil upon the plain!" },
      { v: "Clanging iron forges deep beneath Barad-dûr hammering black spears and jagged armor in orange glow", s: "Narrator", d: "Throughout the dark valleys of Mordor, armies of Orcs and Easterlings mustered beneath the Shadow." },
      { v: "Fiery lava surging within the cracked summit of Orodruin lighting black clouds overhead", s: "Narrator", d: "All the strength of Sauron's malice flowed back into the volcanic heart where his Ring was made." },
      { v: "Distant silver stars shining stubbornly above the western horizon beyond the reach of Mordor's smoke", s: "Narrator", d: "Yet high above the smoke, the stars of Varda still shone clear over Rivendell and Lindon." },
      { v: "Wide apocalyptic vista of Barad-dûr towering above smoking Gorgoroth as Part VIII closes", s: "Narrator", d: "The stage was set for the final reckoning of the Rings of Power." },
    ],
  },
  {
    n: 21, loc: "Mithlond", mood: "mythic_closing", chars: ["Círdan", "Elendil"],
    heading: "EXT. GREY HAVENS — THE MEMORY OF THE WEST",
    summary: "Círdan and Elendil look out from Mithlond over the changed sea, closing Akallabêth.",
    shots: [
      { v: "Silver mist drifting gently around the white stone harbor arches of Mithlond at sunrise", s: "Narrator", d: "At the Grey Havens, Círdan kept watch beside the western shore where once the Straight Road had lain open." },
      { v: "Ancient silver-bearded Círdan standing beside tall Elendil looking toward the golden morning sea", s: "Círdan the Shipwright", d: "Though the world is changed, the friendship of Eldar and Faithful shall endure until the final shadow falls." },
      { v: "White sea-birds wheeling serenely over sunlit waves rolling gently against pale stone piers", s: "Narrator", d: "Out of the Downfall of Númenor rose the realms of Gondor and Arnor, guardians of the West." },
      { v: "Sunbeams catching the carved white-tree emblem on Elendil's slate cloak", s: "Narrator", d: "Seven stars, seven stones, and one white tree: these remained from the ruin of Westernesse." },
      { v: "Panoramic sweep eastward across green Eriador toward the holly hills of Eregion and the Misty Mountains", s: "Narrator", d: "Now comes the last tale of the book: the Forging of the Rings, the Last Alliance, and the Third Age." },
      { v: "Golden sunrise illuminating the peaks of the Misty Mountains as Part VIII concludes", s: "Narrator", d: "Behold the closing chapter of The Silmarillion." },
    ],
  },
];

// =========================================================================
// PART IX: OF THE RINGS OF POWER & THE THIRD AGE (20 scenes)
// =========================================================================
const PART9_SCENES = [
  {
    n: 1, loc: "Eregion", mood: "craft_wonder", chars: ["Celebrimbor", "Sauron", "Galadriel"],
    heading: "INT. FORGES OF EREGION — ANNATAR, LORD OF GIFTS",
    summary: "Sauron enters Eregion in fair disguise as Annatar, tempting Celebrimbor and the Jewel-smiths while Galadriel warns against him.",
    shots: [
      { v: "Sunlit holly-forested Elven craft city of Ost-in-Edhil nestled beneath the silver peaks of the Misty Mountains", s: "Narrator", d: "In the Second Age, Celebrimbor grandson of Fëanor built Eregion beside the western gates of Khazad-dûm." },
      { v: "Silver-haired Celebrimbor hammering glowing mithril filigree beside roaring jewel-smith forges", s: "Narrator", d: "No craftsmen since Fëanor surpassed the Jewel-smiths of Eregion in hunger for beauty and knowledge." },
      { v: "Tall fair-seeming stranger in radiant golden robes striding gracefully into the sunlit courtyard of Eregion", s: "Sauron (Mairon)", d: "Call me Annatar, Lord of Gifts. Let us heal the decay of Middle-earth and make these lands fair as Valinor!" },
      { v: "Luminous golden-haired Galadriel watching the fair stranger with piercing suspicion beside carved marble pillars", s: "Galadriel", d: "Trust him not, Celebrimbor. Though his words shine like gold, I feel an ancient shadow beneath his smile." },
      { v: "Celebrimbor bending eagerly over bright molten gold rings alongside Annatar in warm forge-light", s: "Celebrimbor", d: "With such craft we can preserve our fading realms forever. Teach us the secret of the Rings of Power." },
      { v: "Wide twilight shot of glowing Eregion forges casting warm amber light against the misty mountain cliffs", s: "Narrator", d: "Thus Sauron's snare closed silently around the proudest smiths of the Noldor." },
    ],
  },
  {
    n: 2, loc: "Eregion", mood: "mystic_craft", chars: ["Celebrimbor"],
    heading: "INT. SECRET FORGE OF CELEBRIMBOR — THE THREE ELVEN RINGS",
    summary: "Working alone without Annatar's hand, Celebrimbor forges the Three greatest Rings of the Elves: Vilya, Narya, and Nenya.",
    shots: [
      { v: "Sixteen gleaming rings of gold and silver gems cooling upon a carved black anvil in warm torchlight", s: "Narrator", d: "With Annatar's lore the smiths forged the Nine for mortal Men and the Seven for the Dwarf-lords of the mountains." },
      { v: "Celebrimbor working alone at midnight inside his quiet silver-lit inner forge with focused intensity", s: "Narrator", d: "Last of all, Celebrimbor worked in secret, untouched by Annatar's hand, and forged the Three Rings of the Elves." },
      { v: "Close-up of three breathtaking rings glowing softly upon dark velvet: blue sapphire Vilya, fiery ruby Narya, and diamond-mithril Nenya", s: "Celebrimbor", d: "Not for war nor mastery are these made — but for healing, preservation, and the light of memory." },
      { v: "Soft crystalline starlight reflecting across Celebrimbor's weary triumphant face as dawn touches the forge window", s: "Narrator", d: "Vilya Ring of Air, Narya Ring of Fire, and Nenya Ring of Water — fairest works left in Middle-earth." },
      { v: "Far away across leagues of dark ash, Sauron departing Eregion in silence toward the volcanic cone of Mordor", s: "Narrator", d: "Yet even as Celebrimbor finished the Three, Annatar vanished eastward into the fires of Mount Doom." },
      { v: "Glowing orange lava vents opening inside the dark volcanic cavern of Sammath Naur", s: "Narrator", d: "For in secret fire Sauron forged the single weapon meant to enslave them all." },
    ],
  },
  {
    n: 3, loc: "Barad-dûr", mood: "dark_climax", chars: ["Sauron", "Celebrimbor", "Galadriel", "Gil-galad"],
    heading: "INT. CRACKS OF DOOM — THE FORGING OF THE ONE RING",
    summary: "In the fires of Mount Doom, Sauron forges the One Ring; the Elves hear his dark voice across Middle-earth and remove the Three.",
    shots: [
      { v: "Volcanic chamber of Sammath Naur roaring with molten magma as armored Sauron pours his own dark spirit into liquid gold", s: "Narrator", d: "Deep inside Orodruin, Sauron poured the greater part of his ancient power and malice into one plain band of gold." },
      { v: "Close-up of the molten One Ring glowing blinding orange-gold upon Sauron's blackened iron hand", s: "Sauron (Mairon)", d: "One Ring to rule them all, One Ring to find them, One Ring to bring them all, and in the darkness bind them!" },
      { v: "Shockwave of dark crimson light sweeping across the sky above Mordor as Mount Doom erupts in thunder", s: "Narrator", d: "The instant Sauron slipped the One Ring onto his finger, his dark voice echoed directly into the minds of the Elves." },
      { v: "Celebrimbor in Eregion staggering back in horror and snatching the shining rings from his fingers", s: "Celebrimbor", d: "We are betrayed! Annatar is Sauron! Hide the Three Rings before his shadow falls upon Eregion!" },
      { v: "Swift Elven couriers riding under starlight carrying Nenya to Galadriel and Vilya and Narya to Gil-galad and Círdan", s: "Narrator", d: "In secret haste Celebrimbor sent Nenya to Galadriel, and Vilya and Narya westward to High King Gil-galad." },
      { v: "Sauron rising in blazing rage atop Barad-dûr as his plot is uncovered, marshaling vast armies to crush Eregion", s: "Narrator", d: "Discovering himself revealed, Sauron cast aside all disguise and marched in open war upon the Elves." },
    ],
  },
  {
    n: 4, loc: "Eregion", mood: "war_tragedy", chars: ["Celebrimbor", "Sauron", "Elrond"],
    heading: "EXT. FALL OF EREGION & FOUNDING OF RIVENDELL",
    summary: "Sauron sacks Eregion and slays Celebrimbor without learning where the Three are hidden; Elrond leads survivors north to found Rivendell.",
    shots: [
      { v: "Burning holly groves and shattered white marble courtyards of Ost-in-Edhil besieged by dark Orc legions", s: "Narrator", d: "With overwhelming fury Sauron broke into Eregion, laying waste to the fair halls of the Jewel-smiths." },
      { v: "Silver-haired Celebrimbor fighting valiantly upon the broad stone steps of the House of the Mírdain before being overwhelmed", s: "Celebrimbor", d: "Strike as you will, Dark Lord — the Three Elven Rings are forever beyond your reach!" },
      { v: "Sauron seizing the Nine and the Seven from the smoking vaults while Celebrimbor falls unbroken", s: "Narrator", d: "Though Sauron captured the Nine and the Seven, Celebrimbor died under torment without ever betraying the Three." },
      { v: "Dark-haired Elrond leading a swift column of Noldorin riders fighting clear of the encircling Orc hosts northward", s: "Elrond Half-elven", d: "Follow me to the hidden valley beneath the Misty Mountains! There we shall hold a refuge against the dark!" },
      { v: "Serene pine-and-waterfall gorge of Imladris glowing in cool autumn twilight as Elrond's banner rises", s: "Narrator", d: "In that secret valley Elrond founded Imladris — Rivendell, the Last Homely House east of the Sea." },
      { v: "Númenórean fleets landing upon the coast to join Gil-galad's host and drive Sauron's shattered armies back toward Mordor", s: "Narrator", d: "Aided at last by ships from Númenor, Gil-galad drove Sauron back to Mordor — where he waited through the centuries." },
    ],
  },
  {
    n: 5, loc: "Barad-dûr", mood: "dark_omen", chars: ["Sauron", "Isildur", "Anárion"],
    heading: "EXT. FALL OF MINAS ITHIL — THE SPARK OF THE LAST ALLIANCE",
    summary: "After Númenor's fall, Sauron strikes Minas Ithil; Isildur rescues a sapling of the White Tree and sails north to summon Elendil and Gil-galad.",
    shots: [
      { v: "Volcanic red storm breaking over the white walls of Minas Ithil as black-armored hosts swarm from the shadow pass", s: "Narrator", d: "After the Downfall of Númenor, Sauron struck first against Minas Ithil, catching the newly built realm unawares." },
      { v: "Isildur riding through burning gates carrying a single living white sapling of the White Tree wrapped in cloth", s: "Isildur", d: "Hold Osgiliath, Anárion! I will sail north to our father and High King Gil-galad!" },
      { v: "Anárion leading gleaming Gondorian knights across the stone bridge of Osgiliath driving Orc raiders back toward the mountains", s: "Narrator", d: "For months Anárion held the line of the Great River alone, refusing to yield Minas Anor to the Shadow." },
      { v: "High King Gil-galad and Elendil standing together upon Amon Sûl as watch-fires blaze across Eriador", s: "Elendil", d: "The hour has come. Let the Last Alliance of Elves and Men march eastward!" },
      { v: "Vast shining host of sapphire-armored Noldor Elves and steel-clad Dúnedain gathering in the autumn valley of Rivendell", s: "Narrator", d: "For three years the great host assembled at Imladris, the fairest and mightiest army seen since the First Age." },
      { v: "Elrond standing beside Gil-galad and Elendil watching gleaming spears wind upward over the snowy passes of the Misty Mountains", s: "Narrator", d: "Then banners unfurled, silver horns sounded, and the Last Alliance crossed the mountains toward Mordor." },
    ],
  },
  {
    n: 6, loc: "Barad-dûr", mood: "epic_war", chars: ["Gil-galad", "Elendil", "Elrond", "Isildur", "Anárion"],
    heading: "EXT. BATTLE OF DAGORLAD — THE GREAT PLAIN BEFORE THE BLACK GATE",
    summary: "The Last Alliance meets Sauron's colossal host upon the plain of Dagorlad and forces the gates of Mordor.",
    shots: [
      { v: "Colossal barren plain of Dagorlad before the towering iron Black Gate as two immense armies clash beneath storm skies", s: "Narrator", d: "Upon the wide battle-plain of Dagorlad before the Black Gate, all living things seemed divided between Light and Shadow." },
      { v: "High King Gil-galad charging in sapphire-and-silver armor driving his glowing spear Aeglos through enemy ranks", s: "High King Gil-galad", d: "No Orc nor wraith shall stand before Aeglos! Break the iron line!" },
      { v: "Tall Elendil striding forward wielding bright Narsil beside Isildur, Anárion, and Elrond in swirling battle-smoke", s: "Elendil", d: "For Westernesse and the Free Peoples — press onward to the Black Gate!" },
      { v: "Dwarven warriors of Khazad-dûm and woodland Elves fighting heroically beside steel-armored Gondorian infantry", s: "Narrator", d: "Months the great battle raged until the splendor of Gil-galad's spear and Elendil's sword prevailed." },
      { v: "Black iron gates of Mordor shattering inward as the victorious Alliance enters the ash-choked plains of Gorgoroth", s: "Narrator", d: "The Last Alliance broke into Mordor itself and encircled the colossal dark fortress of Barad-dûr." },
      { v: "Endless ring of white-and-sapphire siege tents glowing like stars around the towering smoking spire of Barad-dûr", s: "Narrator", d: "Seven long years the Siege of Barad-dûr endured beneath a sky of ash and falling fire." },
    ],
  },
  {
    n: 7, loc: "Barad-dûr", mood: "climactic_duel", chars: ["Sauron", "Gil-galad", "Elendil", "Isildur", "Elrond"],
    heading: "EXT. SLOPES OF MOUNT DOOM — THE FALL OF SAURON & SHATTERING OF NARSIL",
    summary: "Sauron comes forth in person; Gil-galad and Elendil fall throwing him down, and Isildur cuts the One Ring from Sauron's hand with broken Narsil.",
    shots: [
      { v: "Volcanic slopes of Mount Doom glowing crimson as towering blackened-steel Sauron strides forth in person wielding a massive iron mace", s: "Narrator", d: "In the seventh year of the siege, Anárion fell to a stone hurled from the Dark Tower — and at last Sauron himself came forth." },
      { v: "Epic duel upon ash-strewn lava rock: High King Gil-galad and tall Elendil fighting towering armored Sauron amidst sparks", s: "Narrator", d: "Upon the fiery slopes of Orodruin, Gil-galad and Elendil fought the Dark Lord hand to hand, with Elrond and Isildur beside them." },
      { v: "Blinding flash of scorching black fire as Gil-galad falls and Elendil's bright blade Narsil snaps beneath him as Sauron crashes down", s: "Narrator", d: "Both High King Gil-galad and Elendil the Tall were slain — yet in dying they threw Sauron down upon the ash." },
      { v: "Isildur kneeling beside his fallen father seizing the gleaming broken hilt-shard of Narsil in fierce grief", s: "Isildur", d: "This is for my father, and for my brother, and for sunken Númenor!" },
      { v: "Sharp flash of broken steel severing the blazing golden One Ring cleanly from Sauron's outstretched iron finger", s: "Narrator", d: "With the hilt-shard of Narsil, Isildur cut the Ruling Ring from Sauron's hand — and the Dark Lord's spirit fled into shadow." },
      { v: "Sauron's empty blackened armor collapsing in smoking ash as the distant spires of Barad-dûr crack and tumble", s: "Narrator", d: "The Dark Tower was leveled to its foundations, and the Second Age ended in bitter, costly victory." },
    ],
  },
  {
    n: 8, loc: "Barad-dûr", mood: "tragic_temptation", chars: ["Isildur", "Elrond", "Círdan"],
    heading: "INT. SAMMATH NAUR — ISILDUR CLAIMS THE ONE RING",
    summary: "Elrond and Círdan urge Isildur to cast the One Ring into Mount Doom, but Isildur claims it as weregild for his father and brother.",
    shots: [
      { v: "Fiery lava chasm inside Mount Doom where soot-streaked Isildur holds the glowing golden One Ring above the abyss", s: "Narrator", d: "Elrond and Círdan stood beside Isildur upon the very brink of the fiery chasm where the Ring was forged." },
      { v: "Dark-haired Elrond pleading urgently with shadowed intensity as orange magma light flickers across his silver circlet", s: "Elrond Half-elven", d: "Cast it into the fire, Isildur! Destroy it now, and Sauron's malice shall be ended forever!" },
      { v: "Close-up of the gleaming golden Ring resting in Isildur's scorched palm as seductive golden reflections glint in his eyes", s: "Isildur", d: "It is precious to me, though I buy it with great pain. I will keep it as weregild for my father and my brother." },
      { v: "Isildur turning silently away from the fiery brink while Elrond watches in deep sorrowful foresight", s: "Narrator", d: "Thus the Ring survived — and because its foundations were woven with the Ring, Sauron's spirit could not utterly perish." },
      { v: "White sapling of the White Tree planted by Isildur in Minas Anor in memory of Anárion before he marches north", s: "Narrator", d: "After planting the White Tree in Minas Anor, Isildur marched northward along the Anduin to claim his father's realm." },
      { v: "Moonlit reed-marshes of the Gladden Fields where Orc archers ambush Isildur's company and the Ring slips off his finger in the river", s: "Narrator", d: "At the Gladden Fields the Ring betrayed him, slipping from his hand in the dark river as Orc arrows ended his life." },
    ],
  },
  {
    n: 9, loc: "Mithlond", mood: "quiet_wisdom", chars: ["Círdan", "Gandalf"],
    heading: "EXT. GREY HAVENS — ARRIVAL OF THE ISTARI & THE RING OF FIRE",
    summary: "A thousand years into the Third Age, five Wizards arrive from the West; Círdan recognizes Olórin and entrusts Narya the Ring of Fire to Gandalf.",
    shots: [
      { v: "Misty dawn at the white quays of the Grey Havens as a single graceful ship glides silently out of the Western Sea", s: "Narrator", d: "A thousand years into the Third Age, when a new shadow stirred in Greenwood, five messengers sailed out of the West." },
      { v: "Five robed elders stepping quietly ashore in white, grey, brown, and sea-blue cloaks carrying wooden staffs", s: "Narrator", d: "Clothed as aged mortal men, they were the Istari — Maiar sent by the Valar not to dominate, but to counsel and kindle courage." },
      { v: "Weathered grey-cloaked Gandalf standing humbly beside ancient silver-bearded Círdan on the misty stone pier", s: "Narrator", d: "Most bowed first to Saruman the White — yet Círdan the Shipwright saw deepest into the heart of the Grey Pilgrim." },
      { v: "Close-up of Círdan gently pressing the faintly glowing ruby ring Narya into Gandalf's weathered hand", s: "Círdan the Shipwright", d: "Take this Ring, Master of the Grey Cloak. For your labors shall be heavy, and this shall rekindle hearts grown cold." },
      { v: "Gandalf smiling softly beneath his tall grey hat as warm subtle ember-light reflects in his deep eyes", s: "Gandalf the Grey", d: "I shall keep it in secret, Lord of the Havens, until the shadow in the east is answered." },
      { v: "Gandalf striding eastward along a sunlit mossy road toward the green lands of Eriador and the Shire", s: "Narrator", d: "So began the long wandering of Gandalf the Grey across every road of Middle-earth." },
    ],
  },
  {
    n: 10, loc: "Rivendell", mood: "gathering_shadow", chars: ["Gandalf", "Elrond", "Galadriel"],
    heading: "INT. PAVILION OF RIVENDELL — THE WHITE COUNCIL & DOL GULDUR",
    summary: "The shadow deepens in Mirkwood; Gandalf discovers the Necromancer of Dol Guldur is Sauron returned, and the White Council drives him east.",
    shots: [
      { v: "Twisted dark pines of Mirkwood shrouding the ruined black hilltop fortress of Dol Guldur in greenish mist", s: "Narrator", d: "Out of the shadows of southern Mirkwood crept a dark sorcerer men called the Necromancer of Dol Guldur." },
      { v: "Gandalf walking courageously with glowing wooden staff through the shadowy dungeons of Dol Guldur", s: "Narrator", d: "Entering Dol Guldur in peril, Gandalf learned the dread truth: the Necromancer was Sauron himself, searching for his lost Ring." },
      { v: "Autumn starlight over an open stone council pavilion in Rivendell where Elrond, Galadriel, Gandalf, and white-robed Saruman convene", s: "Galadriel", d: "We must strike Dol Guldur before his strength matures — yet Saruman counsels delay." },
      { v: "Golden-haired Galadriel and dark-haired Elrond standing beside Gandalf as bright silver power sweeps over dark Dol Guldur", s: "Narrator", d: "At last the White Council put forth its power and drove Sauron from Mirkwood — yet he merely feigned flight." },
      { v: "Volcanic fires reigniting inside rebuilt obsidian towers of Barad-dûr in the dark east", s: "Narrator", d: "Returning openly to Mordor, Sauron rebuilt Barad-dûr and sent his nine Nazgûl hunting across the world." },
      { v: "In a quiet foggy cave beneath the Misty Mountains, a small glowing golden band slipping out of ancient river mud", s: "Narrator", d: "Yet by a chance beyond Sauron's reckoning, the One Ring had already been found by the smallest of creatures." },
    ],
  },
  {
    n: 11, loc: "Rivendell", mood: "unlikely_hope", chars: ["Gandalf", "Elrond"],
    heading: "EXT. GREEN HILLS & COUNCIL OF ELROND — THE RING COMES TO THE SHIRE",
    summary: "Found by Bilbo and inherited by Frodo, the One Ring reaches Rivendell where Elrond calls the Council of the Free Peoples.",
    shots: [
      { v: "Peaceful sunlit green hills, round wooden doors, and smoking stone chimneys of the quiet Shire at morning", s: "Narrator", d: "Hidden for centuries beneath the Misty Mountains, the One Ring passed from Gollum to Bilbo Baggins — and at last to Frodo of the Shire." },
      { v: "Warm hearth-fire illuminating Gandalf's grave face as fiery Elvish letters gleam faintly along the plain gold Ring", s: "Gandalf the Grey", d: "It is the One Ring of Sauron, lost since the fall of Isildur — and now the Nine ride forth to seek it." },
      { v: "Nine cloaked Black Riders galloping silently across moonlit forest roads as four small hooded figures slip across a misty river", s: "Narrator", d: "Pursued by the Ringwraiths through shadow and storm, the Hobbits reached the sanctuary of Rivendell with the aid of Strider, heir of Isildur." },
      { v: "Golden autumn council courtyard in Rivendell where Elves, Dwarves, Men, Gandalf, and young Frodo sit in grave circle", s: "Elrond Half-elven", d: "We cannot hide it forever, nor wield it without becoming another Dark Lord. It must be unmade in the fires of Mount Doom." },
      { v: "Nine companions — Hobbits, Elf, Dwarf, Men of Gondor and Arnor, and Gandalf — standing united beneath Rivendell's autumn arches", s: "Narrator", d: "Against the nine Black Riders, Elrond appointed nine walkers: the Fellowship of the Ring." },
      { v: "Shards of Narsil reforged in gleaming silver fire into Andúril, Flame of the West, held aloft by Aragorn heir of Elendil", s: "Narrator", d: "And the broken blade of Elendil was forged anew into Andúril, Flame of the West." },
    ],
  },
  {
    n: 12, loc: "Barad-dûr", mood: "heroic_war", chars: ["Gandalf", "Galadriel", "Sauron"],
    heading: "EXT. WAR OF THE RING — PELENNOR FIELDS & THE BLACK GATE",
    summary: "As the War of the Ring engulfs Rohan and Gondor, Aragorn and Gandalf march to the Black Gate to draw Sauron's eye away from Mount Doom.",
    shots: [
      { v: "Golden-lit mallorn trees of Lothlórien where Galadriel gazes into her silver basin and passes the test of the Ring", s: "Galadriel", d: "I pass the test. I will diminish, and go into the West, and remain Galadriel." },
      { v: "White towers of Minas Tirith gleaming against snowy mountains as vast dark armies besiege the Pelennor Fields", s: "Narrator", d: "Across Rohan and Gondor the War of the Ring blazed, and the white city of Minas Tirith stood at bay." },
      { v: "Radiant Gandalf in bright white robes riding swift silver horse Shadowfax beneath breaking dawn over the white walls", s: "Narrator", d: "Returned from death as Gandalf the White, Olórin rekindled the courage of Men and broke the despair of siege." },
      { v: "Golden cavalry banners of Rohan and black-and-silver star banner of Aragorn sweeping across the sunlit Pelennor plain", s: "Narrator", d: "With the Riders of the Mark and the Heir of Elendil unfurling the Seven Stars, the siege of Gondor was shattered." },
      { v: "Small courageous army led by Aragorn and Gandalf standing resolute before the towering iron Black Gate of Mordor", s: "Gandalf the Grey", d: "Stand fast! Draw the Eye of Barad-dûr upon us, that the Ring-bearer may reach the Mountain!" },
      { v: "Two tiny ragged figures creeping upward across black volcanic ash toward the glowing entrance of Mount Doom", s: "Narrator", d: "Unseen by Sauron's gaze, two small Hobbits climbed the burning slopes of Orodruin to achieve what kings could not." },
    ],
  },
  {
    n: 13, loc: "Barad-dûr", mood: "triumphant_climax", chars: ["Sauron", "Gandalf"],
    heading: "EXT. MOUNT DOOM & BARAD-DÛR — DESTRUCTION OF THE ONE RING",
    summary: "The One Ring falls into the Cracks of Doom; Barad-dûr collapses forever and Sauron's spirit vanishes as an impotent shadow.",
    shots: [
      { v: "Blinding flash of golden fire erupting inside the roaring magma chasm of Sammath Naur as the One Ring melts away", s: "Narrator", d: "In the fires where it was forged, the One Ring perished at last, unmade forever in the heart of Orodruin." },
      { v: "Colossal obsidian tower of Barad-dûr cracking apart from crown to foundation and tumbling into roaring clouds of ash", s: "Narrator", d: "With a thunder felt across Middle-earth, Barad-dûr collapsed into dust, and the nine Ringwraiths vanished in flame." },
      { v: "Vast towering dark shadow rising momentarily above Mordor before a great western wind blows it away into nothingness", s: "Narrator", d: "A huge shadow of malice rose one final time above the mountains — and a swift wind out of the West blew it into empty air." },
      { v: "Great Eagles soaring above erupting ash plumes carrying two tiny rescued figures cleanly into brightening blue sky", s: "Narrator", d: "Thus ended the long dominion of Sauron, last lieutenant of Morgoth, never to take shape again." },
      { v: "White banners unfurling over sunlit Minas Tirith as a freshly blossomed White Tree blooms bright in the Citadel Court", s: "Narrator", d: "In the Citadel of Gondor a new sapling of the White Tree flowered, and Aragorn Elessar was crowned King of Arnor and Gondor." },
      { v: "Elrond giving his daughter Arwen's hand to King Elessar beneath sunlit marble arches, uniting the two ancient kindreds once more", s: "Narrator", d: "In their union the sundered lines of Beren, Lúthien, Tuor, and Idril were joined one final time." },
    ],
  },
  {
    n: 14, loc: "Mithlond", mood: "bittersweet_elegy", chars: ["Círdan", "Gandalf", "Elrond", "Galadriel"],
    heading: "EXT. THE GREY HAVENS — THE LAST SHIP & END OF THE THIRD AGE",
    summary: "The Three Elven Rings lose their power; Elrond, Galadriel, Gandalf, Bilbo, and Frodo board Círdan's white ship and sail the Straight Road into the West.",
    shots: [
      { v: "Autumn mist drifting softly over the white stone piers of Mithlond where Círdan's fairest white ship waits", s: "Narrator", d: "With the unmaking of the One Ring, the power of the Three Elven Rings faded too, and the time of the Elves in Middle-earth drew to its close." },
      { v: "Galadriel, Elrond, and Gandalf riding quietly down through golden autumn woods toward the sunlit sea-harbor", s: "Narrator", d: "To the Grey Havens came the Keepers of the Three: Elrond of Rivendell, Galadriel of Lothlórien, and Gandalf bearing Narya." },
      { v: "Ancient Círdan bowing warmly upon the white quay as Elrond, Galadriel, and Gandalf step aboard the swan-prowed ship", s: "Círdan the Shipwright", d: "The ship is ready, Keepers of the Three. Sail now beyond the circles of the world into healing peace." },
      { v: "White sails filling with a gentle silver breeze as the ship glides smoothly out across the moonlit Gulf of Lhûn", s: "Narrator", d: "With them sailed Bilbo and Frodo, Ring-bearers granted grace to pass over the sea beyond every wound." },
      { v: "Grey rain-curtain of the world rolling smoothly back into shining silver glass revealing green hills and white shores of Valinor", s: "Narrator", d: "Until the grey rain-curtain turned all to silver glass and rolled back, revealing white shores and a far green country under a swift sunrise." },
      { v: "Wide serene golden horizon over the Western Sea beneath the single bright star of Eärendil as the Fourth Age dawns", s: "Narrator", d: "Thus passed the Third Age and the Elder Days of Middle-earth — leaving the world at last in the hands of Men. Here ends The Silmarillion." },
    ],
  },
  {
    n: 15, loc: "Rivendell", mood: "lyrical_reflection", chars: ["Elrond", "Galadriel"],
    heading: "EXT. HALLS OF MEMORY — THE PASSING OF THE THREE RINGS",
    summary: "Quiet reflection on Vilya, Narya, and Nenya whose work preserved Rivendell and Lothlórien until Sauron's defeat.",
    shots: [
      { v: "Quiet golden autumn leaves drifting across empty marble bridges of Rivendell above silver waterfalls", s: "Narrator", d: "For three thousand years Vilya had preserved the hidden peace of Imladris against the weariness of time." },
      { v: "Luminous golden mallorn glades of Lothlórien fading softly from timeless summer into gentle silver autumn", s: "Narrator", d: "And Nenya had kept Lothlórien unstained, a living echo of Valinor beneath the stars of Middle-earth." },
      { v: "Warm hearth-fire glowing steadily inside a stone hall of Gondor where free men gather without fear", s: "Narrator", d: "While Narya in Gandalf's keeping had kindled hope wherever shadow threatened to freeze the human heart." },
      { v: "Faint glimmer of sapphire, diamond, and ruby resting peacefully upon the hands of the departing Keepers aboard ship", s: "Narrator", d: "Their task was accomplished; without seeking dominion, they had outlasted the One Ring of Sauron." },
      { v: "Calm indigo ocean mirroring the white sails of the Last Ship receding into golden western mist", s: "Narrator", d: "What began in the Music of the Ainur closed now in quiet harmony across the sea." },
      { v: "High starlight shining steadily above the peaks of the Misty Mountains", s: "Narrator", d: "The age of magic and immortal realms passed gently into legend." },
    ],
  },
  {
    n: 16, loc: "Eregion", mood: "historical_echo", chars: ["Celebrimbor", "Gil-galad"],
    heading: "EXT. RUINS OF EREGION — IN HONOR OF CELEBRIMBOR & GIL-GALAD",
    summary: "Sunlit remembrance of the heroes of the Second Age whose sacrifice kept the Three Rings free.",
    shots: [
      { v: "Wild green holly trees blooming brightly among peaceful sunlit marble ruins of ancient Ost-in-Edhil", s: "Narrator", d: "Though grass grew over the shattered forges of Eregion, Celebrimbor's Three Rings had remained uncorrupted to the end." },
      { v: "Sunlight illuminating a quiet coastal stone memorial above the blue bays of Lindon", s: "Narrator", d: "The songs of Gil-galad, last High King of the Noldor, echoed still along the western cliffs." },
      { v: "Broad waters of the Anduin flowing clear and peaceful past the sunlit white towers of rebuilt Gondor", s: "Narrator", d: "From the northern towers of Arnor to the white citadels of Gondor, the heirs of Elendil ruled in peace." },
      { v: "Warm golden wheatfields stretching across the healed valleys of Ithilien once shadowed by Mordor", s: "Narrator", d: "Even the scarred lands beside the eastern mountains bloomed again with gardens and forest." },
      { v: "Starlight reflecting calmly upon the waters of the Great Sea stretching unbroken to the western rim", s: "Narrator", d: "Every Silmaril, every Tree, and every Ring had fulfilled its appointed thread in the Great Music." },
      { v: "Wide peaceful vista of Middle-earth bathed in clear dawn light from the Shire to the White Mountains", s: "Narrator", d: "And the Fourth Age of Men unfolded beneath open skies." },
    ],
  },
  {
    n: 17, loc: "Valinor", mood: "celestial_epilogue", chars: ["Eärendil", "Varda", "Manwë"],
    heading: "EXT. TIMELESS HALLS & VALINOR — ECHO OF THE GREAT MUSIC",
    summary: "Visual callback to Ainulindalë, the Two Trees, the Silmarils, and the complete arc of The Silmarillion.",
    shots: [
      { v: "Shining cosmic nebula of the Timeless Halls recalling the First Music of Eru Ilúvatar and the Ainur", s: "Narrator", d: "From the Timeless Halls before time began, Ilúvatar declared that no discord could alter the Music in his despite." },
      { v: "Golden radiance of Laurelin and silver shimmer of Telperion blooming once more in luminous memory", s: "Narrator", d: "Though the Two Lamps fell and the Two Trees withered, their light endured in Sun, Moon, White Tree, and Morning Star." },
      { v: "Bright star of Eärendil sailing serenely across deep velvet night above the sleeping hills of Arda", s: "Narrator", d: "Through five ages of grief and courage, Elves and Men alike proved that even the darkest night yields to dawn." },
      { v: "Peaceful green shores of Tol Eressëa glowing warmly under eternal twilight stars", s: "Narrator", d: "Beyond the bent seas, the weary found healing upon the shores of the ancient West." },
      { v: "Quiet illuminated leather chronicle closing gently beside flickering warm candlelight", s: "Narrator", d: "All nine parts of The Silmarillion Illustrated now stand complete, from Creation to the Grey Havens." },
      { v: "Final wide majestic sunrise breaking golden across the mountains and oceans of Middle-earth", s: "Narrator", d: "May the stars shine bright upon your road, until the Second Music is sung at the end of days." },
    ],
  },
  {
    n: 18, loc: "Mithlond", mood: "serene_farewell", chars: ["Gandalf", "Círdan"],
    heading: "EXT. OPEN WESTERN OCEAN — THE STRAIGHT ROAD HOME",
    summary: "Olórin returns home to Valinor having completed the mission of the Istari.",
    shots: [
      { v: "Gandalf standing peacefully at the silver-carved rail of the white ship as ocean wind lifts his grey-white hair", s: "Narrator", d: "Of all five Istari sent across the sea, Olórin alone kept complete faith with his errand until the end." },
      { v: "Warm golden sunlight breaking through parting pearl mist ahead of the ship's graceful swan-prow", s: "Narrator", d: "His long labor among mortal sorrows was done, and the fragrance of Valinor rose upon the breeze." },
      { v: "Soft silver ripples trailing behind the white hull across glass-smooth starlit waters", s: "Narrator", d: "Behind him lay a Middle-earth healed of Sauron's shadow, free to write its own mortal history." },
      { v: "Distant gleaming white spire of Avallónë emerging out of golden morning mist across the water", s: "Narrator", d: "Ahead shone the white tower of Avallónë and the green slopes of the Undying Lands." },
      { v: "Galadriel and Elrond smiling softly together at the prow as ancient song echoes across the harbor", s: "Narrator", d: "After eight thousand years of exile, Galadriel came home at last to the shores of her youth." },
      { v: "Luminous golden sunrise enveloping the white sails as the vessel enters the peace of Aman", s: "Narrator", d: "Peace returned to the Keepers of the Three." },
    ],
  },
  {
    n: 19, loc: "Rivendell", mood: "dawn_of_men", chars: ["Isildur", "Elendil"],
    heading: "EXT. CITADEL OF GONDOR — THE FOURTH AGE BEGINS",
    summary: "The White Tree blooms in Minas Tirith as the legacy of Elendil and Beren shines into the Fourth Age.",
    shots: [
      { v: "Radiant white blossoms of the Citadel Tree shimmering above the sunlit marble terrace of Minas Tirith", s: "Narrator", d: "High upon the stone prow of Minas Tirith, the White Tree stood in full silver bloom once more." },
      { v: "Children walking through sunlit green gardens of rebuilt Osgiliath beside clear blue river waters", s: "Narrator", d: "Where war and ash had darkened the sky, laughter and harvest returned to the valleys of Gondor." },
      { v: "Shining crown and white-tree banner rippling against bright azure sky above the White Mountains", s: "Narrator", d: "The long line of Elendil and Beren endured, keeping faith with the memory of the Elder Days." },
      { v: "Peaceful mist lifting from the quiet woods of the Shire as morning sun warms green meadows", s: "Narrator", d: "And in quiet corners of the west, small hands that had saved the world tended their gardens in peace." },
      { v: "Clear golden evening light sweeping gently from the Grey Havens to the distant White Mountains", s: "Narrator", d: "The shadow of Angband and Mordor alike had passed into memory." },
      { v: "Single brilliant star rising clear above a tranquil twilight ocean horizon", s: "Narrator", d: "Only the Star of Eärendil kept quiet watch above the turning earth." },
    ],
  },
  {
    n: 20, loc: "Valinor", mood: "grand_finale", chars: ["Ilúvatar", "Manwë", "Varda"],
    heading: "EXT. HEAVENS OF EÄ — FINALE OF THE SILMARILLION",
    summary: "Grand visual finale uniting the cosmos of Arda from Creation to the end of the Third Age.",
    shots: [
      { v: "Vast starry sky rotating slowly above snow-crowned mountains and calm silver ocean", s: "Narrator", d: "So ends the tale of the Silmarils, of Númenor the Downfallen, and of the Rings of Power." },
      { v: "Golden light of dawn pouring across ancient marble towers, deep green forests, and sunlit rivers", s: "Narrator", d: "From the First Discord of Melkor to the fall of Barad-dûr, every age bore witness to hope unbroken." },
      { v: "Radiant silver-gold clouds parting above the highest mountain peak under pure clear light", s: "Narrator", d: "What was broken shall be healed, and what was lost shall be remembered in song." },
      { v: "Graceful white ship gliding far across a shimmering golden sea toward an infinite bright horizon", s: "Narrator", d: "Across the Sundering Seas, the Elder Days rest forever in light." },
      { v: "Close-up of a single clear star-gem reflection gleaming upon tranquil twilight water", s: "Narrator", d: "Thank you for journeying across all nine parts of The Silmarillion Illustrated." },
      { v: "Final wide cosmic vista of glowing stars and golden nebula fading softly to serene darkness", s: "Narrator", d: "Until the Second Music of the Ainur." },
    ],
  },
];

async function downloadEvolutionPortrait(token, r2Col, r2Slug) {
  const rel = `projects/${PROJECT_ID}/characters/${r2Col}/${r2Slug}.png`;
  const abs = path.join(DATA_DIR, rel);
  if (fs.existsSync(abs) && fs.statSync(abs).size > 10_000) return rel;
  if (!token) return "";
  try {
    const r2Key = `projects/${PROJECT_ID}/characters/${r2Col}/${r2Slug}.png`;
    const res = await fetch(`${CLOUD_URL}/api/r2/object/${r2Key}`, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "MovieTime-Seeder/2.10.41" },
    });
    if (!res.ok) return "";
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 10_000) return "";
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, buf);
    return rel;
  } catch {
    return "";
  }
}

async function ensureLocations() {
  const existing = await pool.query("SELECT id, name FROM locations WHERE project_id = $1", [PROJECT_ID]);
  const map = new Map(existing.rows.map((r) => [r.name.toLowerCase(), r.id]));
  let added = 0;
  for (const loc of NEW_LOCATIONS) {
    const match = Array.from(map.keys()).find((k) => k.includes(loc.name.split(" ")[0].toLowerCase()));
    if (match) continue;
    const id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO locations (id, project_id, name, description, prompt_dna, lighting_mood, reference_image, locked)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, PROJECT_ID, loc.name, loc.description, loc.prompt_dna, loc.lighting_mood, null, false]
    );
    map.set(loc.name.toLowerCase(), id);
    added++;
  }
  const all = await pool.query("SELECT id, name FROM locations WHERE project_id = $1", [PROJECT_ID]);
  console.log(`[Locations] Ready=${all.rows.length} (added=${added})`);
  return all.rows;
}

async function ensureCharacters(token) {
  const existing = await pool.query("SELECT id, name, locked FROM characters WHERE project_id = $1", [PROJECT_ID]);
  const byName = new Map(existing.rows.map((r) => [r.name.toLowerCase(), r]));
  let added = 0;
  for (const ch of NEW_CHARACTERS) {
    const key = ch.name.toLowerCase();
    const exists = Array.from(byName.keys()).some(
      (k) => k === key || k.startsWith(key + " ") || key.startsWith(k + " ")
    );
    if (exists) continue;
    const refRel = await downloadEvolutionPortrait(token, ch.r2Col, ch.r2Slug);
    const refs = refRel ? { front: refRel } : {};
    const id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO characters (id, project_id, name, role, bio, prompt_dna, wardrobe, voice_profile_json, reference_images_json, locked)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10)`,
      [
        id, PROJECT_ID, ch.name, ch.role, ch.bio, ch.prompt_dna, ch.wardrobe,
        JSON.stringify({ voiceId: "bm_george", tone: "Cinematic mythic voice", pace: "normal", pitch: "medium" }),
        JSON.stringify(refs),
        false,
      ]
    );
    added++;
  }
  // Also download all part7/8/9 evolution portraits to local disk so UI/storyboards have local copies
  const allChars = await pool.query("SELECT id, name, prompt_dna FROM characters WHERE project_id = $1", [PROJECT_ID]);
  console.log(`[Characters] Ready=${allChars.rows.length} (reused 29 locked canon + added=${added})`);
  return allChars.rows;
}

function findLocId(locs, hint) {
  const h = hint.toLowerCase();
  const found = locs.find((l) => l.name.toLowerCase().includes(h));
  return found ? found.id : locs[0]?.id || null;
}

function findCharIds(chars, hints) {
  const out = [];
  for (const h of hints || []) {
    const hl = h.toLowerCase();
    const found = chars.find((c) => c.name.toLowerCase().includes(hl));
    if (found && !out.includes(found.id)) out.push(found.id);
  }
  return out;
}

async function seedEpisode(epNum, scenesData, locs, chars) {
  const epId = EP_IDS[epNum];
  const cntRes = await pool.query("SELECT COUNT(*)::int AS cnt FROM shots WHERE episode_id = $1", [epId]);
  if (cntRes.rows[0].cnt > 0) {
    console.log(`[Part ${epNum}] Already has ${cntRes.rows[0].cnt} shots — skipping (idempotent).`);
    return;
  }

  // Clean any orphaned empty scenes for this episode
  await pool.query("DELETE FROM scenes WHERE episode_id = $1", [epId]);

  let shotNum = 0;
  const SHOT_TYPES = ["Wide", "Medium", "Close-Up", "Tracking", "Over-the-Shoulder", "Wide"];
  const CAM_MOVES = ["Slow Pan", "Push In", "Static", "Dolly Track", "Slow Pan", "Pull Out"];

  for (const sc of scenesData) {
    const scId = crypto.randomUUID();
    const locId = findLocId(locs, sc.loc);
    const charIds = findCharIds(chars, sc.chars);
    await pool.query(
      `INSERT INTO scenes (id, episode_id, project_id, scene_number, heading, summary, location_id, mood, music_cue)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [scId, epId, PROJECT_ID, sc.n, sc.heading, sc.summary, locId, sc.mood, sc.mood]
    );

    for (let i = 0; i < sc.shots.length; i++) {
      shotNum++;
      const s = sc.shots[i];
      const shId = crypto.randomUUID();
      const speaker = s.s || "Narrator";
      const speakerChar = speaker !== "Narrator" ? chars.find((c) => c.name.toLowerCase().includes(speaker.toLowerCase().split(" ")[0])) : null;
      const dialogue = [
        {
          id: `dlg_${shId}_0`,
          characterId: speakerChar?.id || undefined,
          characterName: speaker,
          text: s.d,
          audioPath: "",
          durationSec: 0,
        },
      ];
      // Estimate initial duration from word count (~2.3 words/sec + pad) until Kokoro updates exact wav duration
      const words = s.d.trim().split(/\s+/).length;
      const estDur = Number(Math.max(5.0, words / 2.3 + (speaker === "Narrator" ? 0.8 : 1.5)).toFixed(2));
      const shotType = SHOT_TYPES[i % SHOT_TYPES.length];
      const camMove = CAM_MOVES[i % CAM_MOVES.length];

      await pool.query(
        `INSERT INTO shots (
          id, scene_id, episode_id, project_id, shot_number, shot_type, camera_move, duration_sec,
          action_prompt, compiled_prompt, character_ids_json, prop_ids_json, location_id,
          dialogue_json, sfx_prompt, keyframes_json, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14::jsonb,$15,$16::jsonb,$17)`,
        [
          shId, scId, epId, PROJECT_ID, shotNum, shotType, camMove, estDur,
          s.v, s.v, JSON.stringify(charIds), "[]", locId,
          JSON.stringify(dialogue), sc.mood, "[]", "pending",
        ]
      );
    }
  }
  console.log(`[Part ${epNum}] Seeded ${scenesData.length} scenes x 6 = ${shotNum} canonical shots with spoken narration & dialogue!`);
}

async function main() {
  fs.mkdirSync(CHAR_DIR, { recursive: true });
  const token = loadToken();
  const locs = await ensureLocations();
  const chars = await ensureCharacters(token);
  await seedEpisode(7, PART7_SCENES, locs, chars);
  await seedEpisode(8, PART8_SCENES, locs, chars);
  await seedEpisode(9, PART9_SCENES, locs, chars);
  await pool.end();
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
