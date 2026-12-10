export interface AgeEra {
  id: string;
  order: number;
  name: string;
  span: string;
  accent: string;
  summary: string;
  turningPoints: string[];
  youtubeId?: string;
  youtubeLabel?: string;
}

export const AGES_OF_ARDA: AgeEra[] = [
  {
    id: "before-time",
    order: 1,
    name: "Before Time · The Timeless Halls",
    span: "Ainulindalë",
    accent: "#E8C97A",
    summary: "Eru Ilúvatar creates the angelic Ainur and unveils the Great Music. Melkor introduces the First Discord, answered by the Second and Third Themes before Eru speaks 'Eä!' — calling the universe into being.",
    turningPoints: ["The Three Themes of Ilúvatar", "Melkor's First Discord", "The Flame Imperishable sent into the Void", "Descent of the Valar & Maiar into Arda"],
    youtubeId: "tN6g2emuL1U",
    youtubeLabel: "Watch Part 1A (46 min)",
  },
  {
    id: "lamps",
    order: 2,
    name: "Years of the Lamps",
    span: "Spring of Arda (VY 1–3500)",
    accent: "#F59E0B",
    summary: "Aulë and Varda raise two colossal pillars of flame — Illuin in the north and Ormal in the south — bathing symmetric Middle-earth in perpetual golden light until Melkor shatters them from hidden Utumno.",
    turningPoints: ["Raising of Illuin & Ormal", "Isle of Almaren & Spring of Arda", "Founding of Utumno", "Cataclysm of the Fallen Lamps & Retreat to Aman"],
    youtubeId: "H4-16R375VQ",
    youtubeLabel: "Watch Part 1B (37 min)",
  },
  {
    id: "trees",
    order: 3,
    name: "Years of the Trees",
    span: "Bliss of Valinor (YT 1–1500)",
    accent: "#60A5FA",
    summary: "Yavanna sings silver Telperion and golden Laurelin into bloom. Aulë secretly creates the Dwarves, the Elves awaken beneath Varda's stars at Cuiviénen, Melkor is chained, Fëanor forges the Silmarils, and Ungoliant devours the light.",
    turningPoints: ["Birth of Telperion & Laurelin", "Secret Creation of the Dwarves & Ents", "Awakening of the Elves & Chaining of Melkor", "Forging of the Silmarils & Darkening of Valinor"],
    youtubeId: "NFRji8Hzvq4",
    youtubeLabel: "Watch Part 2B (43 min)",
  },
  {
    id: "first-age",
    order: 4,
    name: "First Age · Years of the Sun",
    span: "War of the Jewels (FA 1–590)",
    accent: "#EF4444",
    summary: "Fëanor swears his terrible Oath, the Noldor cross into Middle-earth, the Sun and Moon rise, Men awaken, and five centuries of tragic heroism unfold — Fingolfin's duel, Beren & Lúthien, Túrin Turambar, Gondolin, and the War of Wrath.",
    turningPoints: ["Oath of Fëanor & First Kinslaying", "Rising of the Sun, Moon & Awakening of Men", "Siege of Angband & Fall of Fingolfin", "Beren & Lúthien, Fall of Gondolin & War of Wrath"],
    youtubeId: "J90DeyDUs5Q",
    youtubeLabel: "Watch Part 3A–3C (Live Now!)",
  },
  {
    id: "second-age",
    order: 5,
    name: "Second Age · Númenor & The Rings",
    span: "SA 1–3441",
    accent: "#C8A253",
    summary: "The Valar raise the star-shaped island of Númenor for the Edain. Sauron deceives Celebrimbor to forge the Rings of Power, corrupts Ar-Pharazôn, triggers the Drowning of Númenor, and falls before the Last Alliance.",
    turningPoints: ["Founding of Númenor under Elros", "Forging of the Rings of Power in Eregion", "The Downfall of Númenor (Akallabêth)", "War of the Last Alliance & Cutting of the One Ring"],
  },
  {
    id: "third-age",
    order: 6,
    name: "Third Age · The War of the Ring",
    span: "TA 1–3021",
    accent: "#34D399",
    summary: "The Five Wizards arrive from Valinor, kingdoms wax and wane, Bilbo finds the Ring beneath the Misty Mountains, and Frodo and the Fellowship end Sauron's dominion forever before the Three Rings fade and sail West.",
    turningPoints: ["Arrival of Gandalf & the Istari (~TA 1000)", "Quest of Erebor (The Hobbit)", "The War of the Ring & Mount Doom", "Sailing of the Last Ship from the Grey Havens"],
    youtubeId: "miHy96FETiU",
    youtubeLabel: "Watch: Gandalf's Origin",
  },
];

export interface AtlasRealm {
  id: string;
  name: string;
  region: "Aman (The West)" | "Beleriand (First Age)" | "Middle-earth & Sea";
  x: number; // 0..1000 SVG viewBox
  y: number; // 0..540 SVG viewBox
  era: string;
  color: string;
  summary: string;
  keyFigures: string[];
  youtubeId?: string;
}

export const ATLAS_REALMS: AtlasRealm[] = [
  { id: "valinor", name: "Valinor & Taniquetil", region: "Aman (The West)", x: 115, y: 245, era: "Years of the Trees", color: "#E8C97A", summary: "The Undying Lands beyond the Belegaer Sea, home of the Valar, Ezellohar's Two Trees, and Manwë's throne atop Taniquetil.", keyFigures: ["Manwë", "Varda", "Yavanna", "Aulë"], youtubeId: "H4-16R375VQ" },
  { id: "tirion", name: "Tirion upon Túna", region: "Aman (The West)", x: 175, y: 280, era: "Years of the Trees", color: "#FDE68A", summary: "White-towered city of the Noldor and Vanyar built upon the green hill of Túna in the Calacirya pass.", keyFigures: ["Finwë", "Fëanor", "Fingolfin", "Galadriel"], youtubeId: "-5O4ggfSyQU" },
  { id: "alqualonde", name: "Alqualondë (Haven of Swans)", region: "Aman (The West)", x: 225, y: 235, era: "First Age Prelude", color: "#93C5FD", summary: "Pearl-lit harbor of the Teleri sea-elves and site of the tragic First Kinslaying during the Flight of the Noldor.", keyFigures: ["Olwë", "Fëanor"], youtubeId: "J90DeyDUs5Q" },
  { id: "helcaraxe", name: "The Helcaraxë (Grinding Ice)", region: "Middle-earth & Sea", x: 315, y: 82, era: "First Age Prelude", color: "#38BDF8", summary: "Frozen northern strait of shrieking ice-hills crossed on foot by Fingolfin and Galadriel after Fëanor burned the ships at Losgar.", keyFigures: ["Fingolfin", "Galadriel", "Turgon"], youtubeId: "J90DeyDUs5Q" },
  { id: "angband", name: "Angband & Thangorodrim", region: "Beleriand (First Age)", x: 520, y: 115, era: "First Age", color: "#EF4444", summary: "Morgoth's subterranean iron fortress beneath three volcanic peaks — prison of Maedhros and lair of Balrogs and Glaurung.", keyFigures: ["Morgoth", "Sauron", "Gothmog", "Glaurung"], youtubeId: "ofrKNpKxs6M" },
  { id: "gondolin", name: "Gondolin (The Hidden City)", region: "Beleriand (First Age)", x: 530, y: 228, era: "First Age", color: "#E2E8F0", summary: "King Turgon's secret white marble city encircled by the Echoriath mountains, standing unseen for nearly 400 years.", keyFigures: ["Turgon", "Idril", "Tuor", "Glorfindel"], youtubeId: "ofrKNpKxs6M" },
  { id: "doriath", name: "Doriath & Menegroth", region: "Beleriand (First Age)", x: 585, y: 310, era: "First Age", color: "#34D399", summary: "The enchanted forest kingdom of Thingol and Melian, shielded by the Girdle of Melian around the Thousand Caves.", keyFigures: ["Thingol", "Melian", "Lúthien", "Beleg"], youtubeId: "QU69sfNdflQ" },
  { id: "nargothrond", name: "Nargothrond", region: "Beleriand (First Age)", x: 462, y: 342, era: "First Age", color: "#A78BFA", summary: "Finrod Felagund's vast subterranean riverside stronghold beneath the River Narog, later doomed by Túrin's bridge and Glaurung.", keyFigures: ["Finrod Felagund", "Orodreth", "Túrin Turambar"] },
  { id: "numenor", name: "Númenor (Star Island)", region: "Middle-earth & Sea", x: 318, y: 405, era: "Second Age", color: "#C8A253", summary: "Five-pointed island kingdom gifted to the Edain in the Great Sea until Sauron's deception brought about its cataclysmic drowning.", keyFigures: ["Elros", "Elendil", "Isildur", "Ar-Pharazôn"] },
  { id: "cuivienen", name: "Cuiviénen (Waters of Awakening)", region: "Middle-earth & Sea", x: 895, y: 268, era: "Years of the Trees", color: "#60A5FA", summary: "Starlit eastern bay beside the Sea of Helcar where the Firstborn Elves first opened their eyes and were found by Oromë.", keyFigures: ["Ingwë", "Finwë", "Elwë", "Oromë"], youtubeId: "-5O4ggfSyQU" },
  { id: "lothlorien", name: "Lothlórien & Moria", region: "Middle-earth & Sea", x: 735, y: 278, era: "Third Age", color: "#FBBF24", summary: "Galadriel's timeless Golden Wood resting east of Khazad-dûm, where Durin's Bane slumbered beneath the Misty Mountains.", keyFigures: ["Galadriel", "Celeborn", "Gandalf", "Durin's Bane"], youtubeId: "miHy96FETiU" },
  { id: "mordor", name: "Mordor & Mount Doom", region: "Middle-earth & Sea", x: 830, y: 410, era: "Second & Third Ages", color: "#F97316", summary: "Sauron's ash-choked fortress realm in the southeast where the One Ring was forged — and unmade.", keyFigures: ["Sauron", "Frodo", "Samwise", "Gollum"] },
];

export interface LineageNode {
  id: string;
  name: string;
  title: string;
  house: string;
  gen: number; // 0..5
  parents: string[];
  era: string;
  note: string;
}

export const ROYAL_LINEAGE: LineageNode[] = [
  { id: "finwe", name: "Finwë", title: "First High King of the Noldor", house: "House of Finwë", gen: 0, parents: [], era: "Years of the Trees", note: "Led the Noldor from Cuiviénen to Valinor; slain by Morgoth at Formenos." },
  { id: "thingol", name: "Thingol & Melian", title: "King & Maia Queen of Doriath", house: "Doriath", gen: 0, parents: [], era: "Years of the Trees", note: "Bonded in Nan Elmoth; only union of an Elf and a Maia spirit." },
  { id: "feanor", name: "Fëanor", title: "Forger of the Silmarils", house: "House of Fëanor", gen: 1, parents: ["finwe"], era: "YT → First Age", note: "Son of Finwë & Míriel; swore the Oath that shaped the First Age." },
  { id: "fingolfin", name: "Fingolfin", title: "High King of the Noldor", house: "House of Fingolfin", gen: 1, parents: ["finwe"], era: "YT → First Age", note: "Crossed the Helcaraxë and wounded Morgoth seven times with Ringil." },
  { id: "finarfin", name: "Finarfin", title: "King of the Noldor in Aman", house: "House of Finarfin", gen: 1, parents: ["finwe"], era: "YT → Eternal", note: "Turned back after the Kinslaying; ruled Tirion in wisdom." },
  { id: "luthien", name: "Lúthien Tinúviel", title: "Fairest of All Children", house: "Doriath", gen: 1, parents: ["thingol"], era: "First Age", note: "Sang Morgoth to sleep with Beren and wrested a Silmaril from his Iron Crown." },
  { id: "maedhros", name: "Maedhros", title: "Eldest Son of Fëanor", house: "House of Fëanor", gen: 2, parents: ["feanor"], era: "First Age", note: "Chained to Thangorodrim and rescued by Fingon; bound to the Oath to the bitter end." },
  { id: "turgon", name: "Turgon", title: "King of Gondolin", house: "House of Fingolfin", gen: 2, parents: ["fingolfin"], era: "First Age", note: "Founder of the Hidden City of Gondolin." },
  { id: "galadriel", name: "Galadriel", title: "Lady of Lothlórien", house: "House of Finarfin", gen: 2, parents: ["finarfin"], era: "YT → Third Age", note: "Bearer of Nenya; bridged Valinor's Two Trees all the way to the War of the Ring." },
  { id: "finrod", name: "Finrod Felagund", title: "King of Nargothrond", house: "House of Finarfin", gen: 2, parents: ["finarfin"], era: "First Age", note: "Friend of Men; dueled Sauron in songs of power and gave his life for Beren." },
  { id: "idril", name: "Idril Celebrindal", title: "Princess of Gondolin", house: "House of Fingolfin", gen: 3, parents: ["turgon"], era: "First Age", note: "Wed the mortal Tuor and led survivors out of the burning Fall of Gondolin." },
  { id: "dior", name: "Dior Eluchíl", title: "Heir of Thingol", house: "Doriath", gen: 2, parents: ["luthien"], era: "First Age", note: "Son of Beren & Lúthien; father of Elwing." },
  { id: "earendil", name: "Eärendil & Elwing", title: "The Mariner & Star-Bearer", house: "Half-Elven", gen: 4, parents: ["idril", "dior"], era: "End of First Age", note: "Sailed to Valinor bearing a Silmaril to plead for the Valar's aid in the War of Wrath." },
  { id: "elrond", name: "Elrond Half-Elven", title: "Lord of Rivendell", house: "Half-Elven", gen: 5, parents: ["earendil"], era: "First–Third Age", note: "Chose Elven immortality; father of Arwen Undómiel." },
  { id: "elros", name: "Elros Tar-Minyatur", title: "First King of Númenor", house: "Númenor → Gondor", gen: 5, parents: ["earendil"], era: "Second Age", note: "Chose mortality; direct ancestor of Elendil, Isildur, and Aragorn!" },
];
