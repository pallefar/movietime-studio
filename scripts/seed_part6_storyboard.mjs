#!/usr/bin/env node
/**
 * Canonical Part VI (*Túrin Turambar — The Children of Húrin*) Scene & Shot Storyboard Seeder
 * Populates Episode 6 (fff70e6b-7d76-4cbc-8b90-c8a2ebca280d) with 24 canonical Tolkien scenes
 * x 6 cinematic shots = 144 storyboard shots (idempotent — skips if Episode 6 already has shots).
 */
import crypto from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE, "package.json"));
const { Pool } = require("pg");

const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const EP6_ID = "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d";

const PART6_SCENES = [
  {
    n: 1,
    heading: "EXT. THANGORODRIM — THE SEAT OF HÚRIN",
    mood: "grim_majesty",
    summary: "After the Nirnaeth Arnoediad, Morgoth binds Húrin atop a high peak of Thangorodrim and curses all his kin.",
    shots: [
      "Colossal volcanic spires of Thangorodrim piercing ash-choked crimson skies, chained warrior Húrin seated upon a stone throne on the precipice",
      "Towering armored silhouette of Morgoth wearing the three-Silmaril Iron Crown confronting bound Húrin in fierce wind and embers",
      "Close-up of Húrin's unbroken grey eyes glaring defiantly through blood and soot into shadow, torchlight catching frosted beard",
      "Shadow of Morgoth's outstretched iron gauntlet sweeping southward across the cloud-covered plains of Beleriand below",
      "Morgoth speaking the Doom of the House of Hador as thunder splits the black sky above Angband's iron gates",
      "Wide tragic pull-back showing Húrin forced to watch the distant lands of Dor-lómin shrouded in gathering winter storm",
    ],
  },
  {
    n: 2,
    heading: "INT. HALL OF MORWEN, DOR-LÓMIN — WINTER SHADOW",
    mood: "melancholic",
    summary: "Lady Morwen Eledhwen endures Easterling occupation in snowy Dor-lómin and decides to send young Túrin to Doriath.",
    shots: [
      "Snowbound timber longhouse of Húrin in Dor-lómin beneath low iron clouds, hearth smoke curling into freezing dusk",
      "Lady Morwen Eledhwen, tall dark-haired noblewoman in austere dark wool and silver clasp, watching snowfall beside a narrow window",
      "Young Túrin, dark-haired boy of eight with solemn grey eyes, kneeling by the hearth listening to old Sador the woodcarver",
      "Morwen lifting the ancient Dragon-helm of Dor-lómin from a cedar chest, gleaming gold-and-steel crest of Glaurung catching firelight",
      "Easterling riders patrolling misty snow-covered hills outside the timber stockade of Dor-lómin",
      "Tearless farewell at dawn as Morwen clasps young Túrin's cloak before sending him south with Gethron and Grithnir",
    ],
  },
  {
    n: 3,
    heading: "EXT. WILD LANDS & THE GIRDLE OF MELIAN",
    mood: "mysterious",
    summary: "Young Túrin and his elderly guides cross frozen rivers and pierce the enchanted mist of the Girdle of Melian.",
    shots: [
      "Three cloaked figures trudging across a frostbitten moor beneath snow-laden pine ridges of Hithlum",
      "Dense silver-blue enchanted mist rising among towering ancient beech trees at the border of Doriath",
      "Starving travelers wandering in circles through luminous twilight fog until a silver horn rings through the woods",
      "Beleg Cúthalion, tall Sindarin Elf ranger in forest-green cloak carrying the great yew bow Belthronding, emerging from birch mist",
      "Beleg kneeling gently to offer lembas bread to exhausted young Túrin beneath golden autumn beech canopies",
      "Wide shot of Beleg leading Túrin across the carved stone bridge over the silver river Esgalduin toward Menegroth",
    ],
  },
  {
    n: 4,
    heading: "INT. MENEGROTH, THE THOUSAND CAVES — FOSTER-SON OF THINGOL",
    mood: "regal_wonder",
    summary: "King Thingol and Queen Melian receive the son of Húrin in the star-lit carved halls of Menegroth.",
    shots: [
      "Grand vaulted subterranean hall of Menegroth carved like stone beech trees illuminated by crystal lanterns and silver fountains",
      "Silver-haired King Thingol upon his carved stone throne with radiant Queen Melian beside him in starry robes",
      "Young Túrin standing straight and proud in worn travel wool before the Elven King, holding his head high",
      "Queen Melian gazing softly with sorrowful foresight upon young Túrin, subtle starlight aura around her brow",
      "Thingol raising Túrin as his foster-son while Elven courtiers look on in hushed reverence",
      "High gallery of Menegroth where young Túrin gazes down at crystal streams flowing through ancient carved arches",
    ],
  },
  {
    n: 5,
    heading: "EXT. MARCHES OF DIMBAR — YOUTH IN ARMS WITH BELEG",
    mood: "heroic",
    summary: "Years pass; Túrin grows into a tall, grim warrior fighting Orc raids alongside his dearest friend Beleg Strongbow.",
    shots: [
      "Tall dark-haired young man Túrin in dark Elven mail and grey cloak striding beside Beleg along misty mountain crags of Dimbar",
      "Túrin donning the heirloom Dragon-helm of Dor-lómin, golden dragon crest glinting against stormy mountain skies",
      "Beleg drawing his great black yew bow Belthronding from a moss-covered ridge overlooking a shadowy ravine",
      "Fierce skirmish in pine forest twilight as Túrin and Beleg drive back a raiding band of iron-helmed Orcs",
      "Quiet campfire beneath silver stars where Beleg and Túrin share silent fellowship after battle",
      "Túrin staring northward toward the distant peaks of Hithlum, longing for news of Morwen and his unborn sister",
    ],
  },
  {
    n: 6,
    heading: "INT. HALL OF THINGOL & WOODS OF DORIATH — THE QUARREL WITH SAEROS",
    mood: "tense_tragic",
    summary: "Proud councillor Saeros taunts Túrin at feast and ambushes him in the woods; Saeros plunges to his death across a chasm.",
    shots: [
      "Candlelit banquet table inside Menegroth where dusty battle-worn Túrin sits grimly among refined Elven lords",
      "Haughty Elf councillor Saeros sneering across the table, mocking the mortal women of Dor-lómin in silver goblet light",
      "Túrin hurling a heavy golden drinking vessel in sudden rage across the startled feast hall",
      "Next morning in sun-dappled beech forest: Saeros leaping from behind an ancient trunk with drawn blade to ambush Túrin",
      "Túrin disarming Saeros in swift desperate swordplay and chasing the fleeing councillor toward a roaring rocky gorge",
      "Tragic wide view as Saeros slips at the mossy cliff edge and falls into the white rapids below while Mablung arrives too late",
    ],
  },
  {
    n: 7,
    heading: "EXT. WESTERN WILDERNESS — THE OUTLAWS (GAURWAITH)",
    mood: "gritty",
    summary: "Refusing Thingol's judgment, Túrin flees Doriath and becomes captain of the ragged Gaurwaith outlaws.",
    shots: [
      "Lone cloaked figure of Túrin crossing the misty western border of Doriath into rain-swept wilderness",
      "Rough woodland camp of ragged human outlaws warming scarred hands around a smoky fire under gnarled oaks",
      "Túrin stepping into the firelight, sword drawn and steady, confronting outlaw leader Forweg in quiet menace",
      "Outlaws kneeling or nodding grimly as Túrin claims leadership and forbids them from preying on innocent homesteads",
      "Beleg tracking faint bootprints through muddy ferns and autumn rain, searching tirelessly for his lost friend",
      "King Thingol in Menegroth granting Beleg the black meteoric sword Anglachel from the royal armory while Melian warns of its malice",
    ],
  },
  {
    n: 8,
    heading: "EXT. AMON RÛDH — MÎM THE PETTY-DWARF",
    mood: "eerie_ancient",
    summary: "Túrin's band captures Mîm the Petty-dwarf and makes their hidden lair inside Bar-en-Danwedh beneath the Bald Hill.",
    shots: [
      "Stark red-heathered dome of Amon Rûdh rising like a lonely crown above autumn moorlands of Beleriand",
      "Stooped, white-bearded Petty-dwarf Mîm clutching heavy roots in the dusk as outlaws surround him with spears",
      "Hidden stone doorway concealed behind dry heather opening into ancient vaulted dwarf-halls inside Amon Rûdh",
      "Torchlit cavern of Bar-en-Danwedh where Mîm reluctantly trades shelter for his life, bitter resentment burning in his eyes",
      "Túrin sitting beside Mîm in the shadowed stone hall, listening to old tales of the Petty-dwarves before the Elves came",
      "Winter snowfall blanketing Amon Rûdh as a lone dark-cloaked Elf climbs the icy slope bearing a heavy bundle",
    ],
  },
  {
    n: 9,
    heading: "INT. BAR-EN-DANWEDH — REUNION OF TÚRIN AND BELEG",
    mood: "bittersweet",
    summary: "Beleg finds Túrin on Amon Rûdh, brings the Dragon-helm and Thingol's pardon, and stays to defend the Land of Bow and Helm.",
    shots: [
      "Beleg stepping out of swirling snow into the torchlit stone hall of Amon Rûdh, frost glistening on his dark hair",
      "Emotional embrace between Túrin and Beleg beside the fire while Mîm watches suspiciously from the shadows",
      "Beleg unwrapping the gleaming Dragon-helm of Dor-lómin and presenting Thingol's pardon, which proud Túrin gently declines",
      "Wide panoramic view of the Land of Bow and Helm: bannerless patrols defending wooded vales against Orc scouts",
      "Mîm slipping out alone into foggy moonlit crags, whispering bitterly as Orc spies close in through the heather",
      "Dark legions of Angband Orcs silently scaling the steep red cliffs of Amon Rûdh under cover of night",
    ],
  },
  {
    n: 10,
    heading: "EXT. SUMMIT OF AMON RÛDH — BETRAYAL & CAPTURE",
    mood: "intense_action",
    summary: "Orcs storm Bar-en-Danwedh through Mîm's treachery; the outlaws fall, Beleg is left wounded, and Túrin is taken in chains.",
    shots: [
      "Chaos of torchlight and clashing steel inside the narrow dwarf-tunnels of Amon Rûdh as Orcs pour through the secret stair",
      "Túrin fighting back-to-back with Beleg upon the rocky summit beneath a pale blood-rimmed moon",
      "Iron net hurled over Túrin as snarling Orc captains drag him down in heavy chains toward Angband",
      "Mîm creeping over the silent battlefield at dawn with a jagged blade until wounded Beleg rises and drives him away",
      "Beleg tending his bleeding shoulder beside the cairn of fallen comrades, vowing to rescue Túrin before Angband's gates",
      "Dark road northward through blasted ash-woods as chained Túrin stumbles under Orc whips",
    ],
  },
  {
    n: 11,
    heading: "EXT. TAUR-NU-FUIN — GWINDOR & THE FATEFUL NIGHT",
    mood: "dread_horror",
    summary: "Beleg meets escaped slave Gwindor in the haunted Forest of Nightshade and rescues unconscious Túrin from the Orc camp.",
    shots: [
      "Twisted black pine forest of Taur-nu-Fuin choked with mist and nightmare shadows beneath thunderheads",
      "Gwindor of Nargothrond, gaunt silver-haired Elf bearing the scars of Angband's mines and a missing left hand, meeting Beleg in the dark",
      "Storm-lashed Orc encampment glowing with smoky watchfires where bound Túrin lies senseless beside a gnarled tree",
      "Beleg and Gwindor silently cutting down Orc sentries in pouring rain and carrying unconscious Túrin into a thicket",
      "Close-up of the black meteoric blade Anglachel slipping against iron shackles in pitch-black thunderlight, pricking Túrin's foot",
      "Devastating lightning flash revealing horrified Túrin standing over fallen Beleg, recognizing his dearest friend too late",
    ],
  },
  {
    n: 12,
    heading: "EXT. POOLS OF IVRIN — GRIEF & HEALING",
    mood: "sorrowful_grace",
    summary: "Mute with grief, Túrin buries Beleg with Belthronding and is led by Gwindor to the crystal Pools of Ivrin where he weeps at last.",
    shots: [
      "Grey misty dawn in Taur-nu-Fuin as numb, silent Túrin lays Beleg to rest beside the great bow Belthronding",
      "Gwindor gently guiding hollow-eyed Túrin down pine-clad slopes away from the haunted northern forest",
      "Pristine silver waterfall and shimmering emerald Pools of Ivrin under pure morning light beneath the Mountains of Shadow",
      "Túrin kneeling at the crystal water's edge, drinking deeply as bitter grief finally breaks into healing tears",
      "Gwindor holding the dark blade Anglachel, whispering of Nargothrond and of Finduilas waiting in the hidden fortress",
      "Wide shot of the two weary travelers following the foaming river Narog southward toward the hidden gates",
    ],
  },
  {
    n: 13,
    heading: "INT. NARGOTHROND — MORMEGIL, THE BLACK SWORD",
    mood: "dark_splendor",
    summary: "In the cavern-kingdom of Nargothrond, Túrin reforges Anglachel into Gurthang and rises as Mormegil beside King Orodreth.",
    shots: [
      "Towering riverside cliffs of the roaring Narog pierced by the mighty carved stone doors of Nargothrond",
      "Elven forge inside Nargothrond glowing violet-white as smiths reforge the black meteoric blade Gurthang with pale fire along its edges",
      "Túrin in blackened silver-chased armor, renamed Agarwaen and Mormegil, drawing gleaming black Gurthang in the pillared hall",
      "Golden-haired Princess Finduilas gazing with conflicted longing at grim Túrin while Gwindor watches quietly in sorrow",
      "Council chamber of King Orodreth where Túrin argues fiercely to abandon secrecy and wage open war against Angband",
      "Elven masons raising a colossal arched stone bridge across the surging river Narog against Gwindor's solemn warning",
    ],
  },
  {
    n: 14,
    heading: "EXT. GATES OF NARGOTHROND — MESSENGERS OF ULMO",
    mood: "ominous_warning",
    summary: "Gelmir and Arminas bring Ulmo's warning to cast down the great bridge, but proud Túrin rejects their counsel.",
    shots: [
      "Two sea-cloaked Elves, Gelmir and Arminas, riding swift grey steeds across the newly built stone bridge of Nargothrond",
      "Great carved hall where Gelmir delivers Lord Ulmo's prophecy of looming fire and dragon-wrath from the north",
      "Túrin standing tall before King Orodreth, coldly dismissing secrecy as cowardice while his hand rests on Gurthang",
      "Gwindor speaking softly to Finduilas beside a sunlit balcony, warning her that the Doom of Húrin walks inside their walls",
      "Far to the north, smoke and sulfur rising across the plains of Talath Dirnen as an army of Angband marches south",
      "Vast golden-scaled silhouette of Glaurung the Father of Dragons crawling out of volcanic fog at the head of Orc hosts",
    ],
  },
  {
    n: 15,
    heading: "EXT. FIELD OF TUMHALAD — THE SHATTERING OF NARGOTHROND",
    mood: "epic_tragedy",
    summary: "The host of Nargothrond is trapped on the Field of Tumhalad; King Orodreth falls and dying Gwindor charges Túrin to save Finduilas.",
    shots: [
      "Glittering Elven cavalry of Nargothrond charging across open autumn plains into an overwhelming wall of Orc spears and dragon-fire",
      "Glaurung unleashing a blinding river of flame across the Field of Tumhalad, turning green grass to black ash",
      "Túrin in his blackened dwarf-mask cutting through burning chaos with Gurthang to reach mortally wounded Gwindor",
      "Gwindor dying in Túrin's arms amidst drifting embers, crying out that only Finduilas stands between Túrin and his doom",
      "Túrin galloping furiously back toward the smoking cliffs of Nargothrond as black smoke towers into the sky",
      "The great stone bridge over the Narog standing intact — the fatal highway carrying Orcs and dragon straight into the city",
    ],
  },
  {
    n: 16,
    heading: "EXT. BRIDGE OF NARGOTHROND — THE SPELL OF GLAURUNG",
    mood: "hypnotic_dread",
    summary: "Glaurung traps Túrin in his golden serpent gaze on the bridge while Orcs drag crying Finduilas away into captivity.",
    shots: [
      "Shattered carved doors of Nargothrond pouring black smoke while terrified captives are marched in chains across the stone bridge",
      "Túrin rushing onto the bridge with black sword raised, suddenly frozen as colossal Glaurung uncoils directly before him",
      "Extreme close-up of Glaurung's blazing golden slit-pupiled eyes locking onto Túrin in cold mesmeric malice",
      "Finduilas looking back across the smoky bridge, crying Túrin's name as Orcs drag her toward the northern hills",
      "Glaurung whispering venomous half-truths that Morwen and Nienor starve in Dor-lómin, twisting Túrin's heart away from Finduilas",
      "Released from the spell too late, Túrin racing blindly northward into freezing snow while Nargothrond burns behind him",
    ],
  },
  {
    n: 17,
    heading: "EXT. FROZEN DOR-LÓMIN — TOO LATE",
    mood: "bleak_fury",
    summary: "Túrin returns to snowbound Dor-lómin only to discover Morwen and Nienor fled to Doriath years ago, and slays Brodda in fury.",
    shots: [
      "Bitter white blizzard sweeping across the abandoned, rotting timber halls of Húrin in Dor-lómin",
      "Túrin stumbling through the snow-choked doorway, finding only cold ashes and empty rafters",
      "Smoky mead-hall of Easterling lord Brodda where Túrin storms in frost-covered cloak demanding news of his mother",
      "Aerin, pale kinwoman of Húrin, revealing through tears that Lady Morwen and Nienor departed long ago for Doriath",
      "Blazing rage as Túrin draws black Gurthang in the crowded hall, realizing Glaurung deceived him while Finduilas perished",
      "Smoke rising from Brodda's burning hall in the snow as broken-hearted Túrin flees southward toward Brethil",
    ],
  },
  {
    n: 18,
    heading: "EXT. FOREST OF BRETHIL — THE MOUND OF FINDUIlAS",
    mood: "haunting_sorrow",
    summary: "The Woodmen of Brethil lead Túrin to Haudh-en-Elleth, the green grave mound of Finduilas slain by Orcs at the Crossings of Teiglin.",
    shots: [
      "Deep emerald woods of Brethil veiled in gentle autumn mist above the rushing waters of the river Teiglin",
      "Woodman captain Dorlas halting Túrin before a fresh green turf mound crowned with white forest flowers",
      "Túrin collapsing to his knees beside Haudh-en-Elleth, pressing his forehead to the cold earth in silent devastation",
      "Brandir the Lame, gentle healer and lord of the Haladin, carrying stricken Túrin into the hill-fortress of Ephel Brandir",
      "Túrin renouncing his past and taking the name Turambar — Master of Doom — swearing to protect the folk of Brethil",
      "Quiet wooden watchtower of Ephel Brandir overlooking forested valleys while distant smoke curls above Nargothrond",
    ],
  },
  {
    n: 19,
    heading: "EXT. AMON ETHIR — MORWEN AND NIENOR IN THE DRAGON-MIST",
    mood: "eerie_tragic",
    summary: "Seeking Túrin from Doriath, Morwen and Nienor are caught by Glaurung's foul steam at Amon Ethir; Glaurung erases Nienor's memory.",
    shots: [
      "Grey-haired Lady Morwen and fair golden-haired Nienor riding with Mablung's Elven escort toward the ruined hills of Nargothrond",
      "Poisonous yellow-white vapor erupting from the boiling river Narog as Glaurung slides out of the ruined halls",
      "Panicked horses scattering into blinding fog while Mablung searches desperately for lost Lady Morwen",
      "Young Nienor standing alone atop the misty hill of Amon Ethir as the massive horned head of Glaurung rises out of the mist",
      "Glaurung casting a cold spell of total amnesia over Nienor's terrified eyes until all memory of her name and past vanishes",
      "Barefoot, bewildered Nienor fleeing blindly through dark rainstorm woods toward the borders of Brethil",
    ],
  },
  {
    n: 20,
    heading: "EXT. HAUDH-EN-ELLETH — TURAMBAR FINDS NÍNIEL",
    mood: "tender_foreboding",
    summary: "During a summer storm, Turambar finds the amnesiac maiden weeping on Finduilas's mound, names her Níniel, and marries her in Brethil.",
    shots: [
      "Violent summer thunderstorm washing over the green mound of Haudh-en-Elleth in the woods of Brethil",
      "Túrin wrapping his dry grey cloak around trembling, tear-stained Níniel who remembers nothing of her own name",
      "Gentle firelit healing house of Brandir in Ephel Brandir where Níniel slowly learns speech again under quiet care",
      "Golden autumn sunlight through birch trees as Túrin and Níniel walk together in fleeting peace, unaware of their shared blood",
      "Simple torchlit wedding feast of the Woodmen of Brethil while Brandir watches from the shadows with aching foreboding",
      "Far to the south, Glaurung stirring atop his hoard in Nargothrond, smelling the presence of Húrin's children in Brethil",
    ],
  },
  {
    n: 21,
    heading: "EXT. FOREST OF BRETHIL — THE COMING OF GLAURUNG",
    mood: "rising_dread",
    summary: "Glaurung crawls northward scorching the woods of Brethil; Túrin resolves to ambush the Great Worm at the ravine of Cabed-en-Aras.",
    shots: [
      "Red glare glowing along the southern horizon as ancient oak forests catch fire beneath Glaurung's crawling belly",
      "Terrified Woodmen gathering at Ephel Brandir as ash drifts down like grey snow across the timber walls",
      "Túrin strapping black Gurthang across his back, kissing weeping pregnant Níniel goodbye before marching to the gorge",
      "Deep narrow chasm of Cabed-en-Aras where the wild river Teiglin thunders between sheer wet cliffs",
      "Túrin and young Hunthor climbing down slick moss-covered cliff faces into the roaring misty abyss beneath the crossing",
      "Colossal dark ridge of Glaurung's scaled back cresting the fiery cliff rim above the narrow gorge at midnight",
    ],
  },
  {
    n: 22,
    heading: "EXT. CABED-EN-ARAS — THE SLAYING OF GLAURUNG",
    mood: "climax_action",
    summary: "As Glaurung stretches across the chasm of Cabed-en-Aras, Túrin climbs beneath him and drives Gurthang to the hilt into the dragon's soft belly.",
    shots: [
      "Glaurung spanning the roaring canyon like a mountain of blazing iron scales, sparks and steam pouring down into the gorge",
      "Falling boulder striking Hunthor into the abyss as Túrin presses flat against the trembling wet rock wall alone",
      "Túrin leaping out onto a narrow ledge directly beneath the dragon's pale glowing unarmored underside",
      "With both hands on the hilt, Túrin thrusting the black meteoric sword Gurthang straight upward to the crossguard into Glaurung",
      "Earth-shattering roar of the Great Worm thrashing in agony across the burning cliff edge, showering trees with black venom",
      "Túrin pulling Gurthang free as toxic black dragon-blood burns his hand and sends him collapsing senseless on the brink",
    ],
  },
  {
    n: 23,
    heading: "EXT. CABED-EN-ARAS — THE DYING REVELATION OF GLAURUNG",
    mood: "devastating_tragedy",
    summary: "Níniel rushes to unconscious Túrin; with his last breath Glaurung lifts the spell and reveals she is Nienor, sister of Túrin.",
    shots: [
      "Ash-veiled dawn over the smoking gorge as Níniel runs frantically through scorched trees to bind fallen Túrin's burned hand",
      "Dying Glaurung opening one dimming golden eye beside the cliff edge, speaking his final poisoned truth to Níniel",
      "Horrifying flash of restored memory flooding Nienor's eyes as she realizes the man she married is her own brother Túrin",
      "Glaurung breathing out his last black smoke and dying silently on the scorched rocks while Nienor stares in shattering grief",
      "Nienor whispering farewell to unconscious Túrin and leaping from the sheer brink of Cabed-en-Aras into the white roaring waters",
      "Brandir arriving at the cliff edge in tears, witnessing the river swallow the daughter of Húrin forever",
    ],
  },
  {
    n: 24,
    heading: "EXT. CABED-EN-ARAS & STONE OF THE HAPLESS — THE VOICE OF GURTHANG",
    mood: "solemn_mythic",
    summary: "Mablung confirms Brandir's words; broken by the Doom of Morgoth, Túrin falls upon Gurthang, and the Elves raise the Stone of the Hapless.",
    shots: [
      "Mablung of Doriath arriving in the smoking woods, confirming in quiet grief how Nienor was lost in Glaurung's mist",
      "Túrin fleeing wildly back to the silent brink of Cabed-en-Aras, drawing the black sword Gurthang beneath a pale grey sky",
      "Close-up of the dark meteoric blade planted upright in the scorched earth as Túrin asks Gurthang whether it will slay him swiftly",
      "Wide solemn silhouette against misty canyon light as Túrin Turambar meets his end and the black sword shatters in two",
      "Elves and Woodmen laying the broken blade beside Túrin and carving grey Cirth runes upon the tall Stone of the Hapless",
      "Final timeless panoramic shot: the grey standing stone overlooking the silver gorge of Teiglin beneath clearing First Age starlight",
    ],
  },
];

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || "postgresql://movietime:movietime@127.0.0.1:5432/movietime",
  });
  try {
    const existing = await pool.query("SELECT COUNT(*)::int AS cnt FROM shots WHERE episode_id = $1", [EP6_ID]);
    if (existing.rows[0].cnt > 0) {
      console.log(`[Part VI Seeder] Episode 6 already has ${existing.rows[0].cnt} shots — skipping seed.`);
      return;
    }

    let shotGlobal = 1;
    let scenesInserted = 0;
    let shotsInserted = 0;
    for (const sc of PART6_SCENES) {
      const scId = crypto.randomUUID();
      await pool.query(
        `INSERT INTO scenes (id, episode_id, project_id, scene_number, heading, summary, mood, music_cue)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [scId, EP6_ID, PROJECT_ID, sc.n, sc.heading, sc.summary, sc.mood, "orchestral_first_age_tragedy"]
      );
      scenesInserted++;
      for (const prompt of sc.shots) {
        const shId = crypto.randomUUID();
        const shotType = shotGlobal % 3 === 1 ? "Wide" : shotGlobal % 3 === 2 ? "Medium" : "Close-Up";
        const camMove = shotGlobal % 2 === 0 ? "Slow Dolly In" : "Slow Pan";
        await pool.query(
          `INSERT INTO shots (id, scene_id, episode_id, project_id, shot_number, shot_type, camera_move, duration_sec, action_prompt, compiled_prompt, sfx_prompt, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pending')`,
          [
            shId,
            scId,
            EP6_ID,
            PROJECT_ID,
            shotGlobal,
            shotType,
            camMove,
            4,
            prompt,
            `${prompt}, painterly Alan Lee and John Howe First Age Tolkien oil illustration, cinematic chiaroscuro lighting, no text`,
            "wind and atmospheric orchestral swell",
          ]
        );
        shotGlobal++;
        shotsInserted++;
      }
    }
    console.log(`[Part VI Seeder] Seeded Episode 6: ${scenesInserted} canonical scenes, ${shotsInserted} shots!`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error("[FATAL]", e);
  process.exit(1);
});
