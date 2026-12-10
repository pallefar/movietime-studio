export interface ArdaDleChar {
  id: string;
  name: string;
  order: "Vala" | "Maia" | "Elf (Noldor)" | "Elf (Sindar/Half)" | "Man" | "Dwarf" | "Spirit of Void";
  age: "Before Time" | "Years of the Trees" | "First Age" | "Second Age" | "Third Age";
  realm: "Valinor" | "Angband / Mordor" | "Beleriand" | "Númenor" | "Middle-earth";
  alignment: "Light" | "Tragic / Oath-Bound" | "Shadow";
  relic: string;
  hint: string;
}

export const ARDADLE_POOL: ArdaDleChar[] = [
  { id: "melkor", name: "Melkor (Morgoth)", order: "Vala", age: "Before Time", realm: "Angband / Mordor", alignment: "Shadow", relic: "Iron Crown", hint: "The First Dark Lord before Sauron." },
  { id: "feanor", name: "Fëanor", order: "Elf (Noldor)", age: "Years of the Trees", realm: "Valinor", alignment: "Tragic / Oath-Bound", relic: "The Silmarils", hint: "Forged three jewels of living light." },
  { id: "galadriel", name: "Galadriel", order: "Elf (Noldor)", age: "Years of the Trees", realm: "Middle-earth", alignment: "Light", relic: "Nenya (Ring of Water)", hint: "Her golden hair inspired the Silmarils." },
  { id: "fingolfin", name: "Fingolfin", order: "Elf (Noldor)", age: "First Age", realm: "Beleriand", alignment: "Light", relic: "Ringil", hint: "Wounded Morgoth seven times in single combat." },
  { id: "gandalf", name: "Gandalf (Olórin)", order: "Maia", age: "Before Time", realm: "Middle-earth", alignment: "Light", relic: "Narya & Glamdring", hint: "Student of Nienna sent across the sea." },
  { id: "sauron", name: "Sauron (Mairon)", order: "Maia", age: "Before Time", realm: "Angband / Mordor", alignment: "Shadow", relic: "The One Ring", hint: "Chief lieutenant of Morgoth and Lord of Rings." },
  { id: "luthien", name: "Lúthien Tinúviel", order: "Elf (Sindar/Half)", age: "First Age", realm: "Beleriand", alignment: "Light", relic: "Song of Enchantment", hint: "Sang Morgoth to sleep upon his iron throne." },
  { id: "manwe", name: "Manwë Súlimo", order: "Vala", age: "Before Time", realm: "Valinor", alignment: "Light", relic: "Winds & Great Eagles", hint: "Elder King enthroned atop Taniquetil." },
  { id: "yavanna", name: "Yavanna", order: "Vala", age: "Before Time", realm: "Valinor", alignment: "Light", relic: "Two Trees of Valinor", hint: "Queen of the Earth whose prayer created the Ents." },
  { id: "aule", name: "Aulë", order: "Vala", age: "Before Time", realm: "Valinor", alignment: "Light", relic: "The Two Lamps", hint: "Smith of the Valar who secretly crafted the Dwarves." },
  { id: "ungoliant", name: "Ungoliant", order: "Spirit of Void", age: "Years of the Trees", realm: "Valinor", alignment: "Shadow", relic: "Unlight Webs", hint: "Devoured the sap of Telperion and Laurelin." },
  { id: "earendil", name: "Eärendil", order: "Elf (Sindar/Half)", age: "First Age", realm: "Beleriand", alignment: "Light", relic: "Vingilot & Silmaril", hint: "Sailed across the sky as the Morning Star." },
  { id: "turin", name: "Túrin Turambar", order: "Man", age: "First Age", realm: "Beleriand", alignment: "Tragic / Oath-Bound", relic: "Gurthang (Black Sword)", hint: "Slayer of Glaurung under Morgoth's curse." },
  { id: "elrond", name: "Elrond", order: "Elf (Sindar/Half)", age: "First Age", realm: "Middle-earth", alignment: "Light", relic: "Vilya (Ring of Air)", hint: "Twin brother of Elros and Lord of Rivendell." },
  { id: "elros", name: "Elros", order: "Man", age: "Second Age", realm: "Númenor", alignment: "Light", relic: "Sceptre of Númenor", hint: "Chose mortality to become the First King of Númenor." },
  { id: "durin", name: "Durin the Deathless", order: "Dwarf", age: "Years of the Trees", realm: "Middle-earth", alignment: "Light", relic: "Khazad-dûm", hint: "Eldest of the Seven Fathers of the Dwarves." },
  { id: "beren", name: "Beren Erchamion", order: "Man", age: "First Age", realm: "Beleriand", alignment: "Light", relic: "Ring of Barahir", hint: "Mortal ranger who pried a Silmaril from Morgoth's Iron Crown." },
  { id: "turgon", name: "King Turgon", order: "Elf (Noldor)", age: "First Age", realm: "Beleriand", alignment: "Light", relic: "Glamdring", hint: "Builder of the Hidden White City of Gondolin." },
  { id: "finrod", name: "Finrod Felagund", order: "Elf (Noldor)", age: "First Age", realm: "Beleriand", alignment: "Light", relic: "Nargothrond", hint: "Dueled Sauron in songs of power and gave his life for Beren." },
  { id: "glaurung", name: "Glaurung", order: "Spirit of Void", age: "First Age", realm: "Angband / Mordor", alignment: "Shadow", relic: "Dragon-Spell", hint: "The Father of Dragons who cursed Túrin and sacked Nargothrond." },
  { id: "gothmog", name: "Gothmog", order: "Maia", age: "Before Time", realm: "Angband / Mordor", alignment: "Shadow", relic: "Black Axe & Flame Whip", hint: "Lord of Balrogs who slew Fëanor, Fingon, and Ecthelion." },
  { id: "bombadil", name: "Tom Bombadil", order: "Spirit of Void", age: "Before Time", realm: "Middle-earth", alignment: "Light", relic: "Old Forest Song", hint: "Eldest and fatherless — completely immune to the One Ring." },
  { id: "aragorn", name: "Aragorn II Elessar", order: "Man", age: "Third Age", realm: "Middle-earth", alignment: "Light", relic: "Andúril (Flame of the West)", hint: "Heir of Isildur and 60th-generation descendant of Elros." },
  { id: "frodo", name: "Frodo Baggins", order: "Man", age: "Third Age", realm: "Middle-earth", alignment: "Light", relic: "Phial of Galadriel & Sting", hint: "Bore the One Ring to Mount Doom aided by Eärendil's bottled starlight." },
];

export interface TriviaQuestion {
  q: string;
  options: string[];
  answer: number;
  explanation: string;
  source: string;
}

export const LORE_TRIVIA: TriviaQuestion[] = [
  {
    q: "Who was Sauron's true master during the First Age?",
    options: ["Saruman", "Melkor (Morgoth)", "Ungoliant", "Gothmog"],
    answer: 1,
    explanation: "Sauron (originally Mairon) was a Maia who served as chief captain to Melkor, the mightiest fallen Vala.",
    source: "Valaquenta · Part 1A",
  },
  {
    q: "What were the names of the Two Trees that illuminated Valinor before the Sun and Moon?",
    options: ["Illuin & Ormal", "Telperion & Laurelin", "Nimloth & Mallorn", "Varda & Yavanna"],
    answer: 1,
    explanation: "Silver Telperion and golden Laurelin were sung into bloom by Yavanna upon Ezellohar.",
    source: "Chapter I · Part 1B",
  },
  {
    q: "Why did Aulë create the Seven Fathers of the Dwarves in secret?",
    options: ["To fight Melkor", "He was impatient for students to teach his crafts", "To mine the Silmarils", "Yavanna asked him to"],
    answer: 1,
    explanation: "Aulë longed for learners to share his lore of stone and metal before the Children of Ilúvatar awoke.",
    source: "Chapter II · Part 1B",
  },
  {
    q: "In Letter #131 (expanded in 2023), who did Tolkien write his famous 10,000-word Legendarium overview to?",
    options: ["C.S. Lewis", "Milton Waldman", "W.H. Auden", "Christopher Tolkien"],
    answer: 1,
    explanation: "Tolkien wrote Letter #131 to publisher Milton Waldman in late 1951 pitching The Silmarillion and LOTR together.",
    source: "Letters of J.R.R. Tolkien #131",
  },
  {
    q: "What was Gandalf's original name in Valinor before sailing to Middle-earth?",
    options: ["Curumo", "Aiwendil", "Olórin", "Mairon"],
    answer: 2,
    explanation: "Olórin was the wisest of the Maiar and a student of Nienna, Lady of Pity.",
    source: "Valaquenta & Letter #156",
  },
  {
    q: "How many times did Fëanor ask Galadriel for a single strand of her hair?",
    options: ["Once", "Twice", "Three times", "Seven times"],
    answer: 2,
    explanation: "Three times Fëanor begged and three times Galadriel refused — yet millennia later she gifted three strands to Gimli.",
    source: "Unfinished Tales",
  },
  {
    q: "What terrible act stained the Flight of the Noldor at Alqualondë?",
    options: ["The Breaking of the Lamps", "The First Kinslaying", "The Fall of Gondolin", "The Curse of Húrin"],
    answer: 1,
    explanation: "Fëanor's host fought the Teleri sea-elves to seize their swan-ships, drawing the Doom of Mandos.",
    source: "Chapter IX · Part 3A",
  },
  {
    q: "From what were the Sun and the Moon created?",
    options: ["Fallen stars of Varda", "The last golden fruit of Laurelin & last silver flower of Telperion", "Two shattered Silmarils", "Fire from Mount Doom"],
    answer: 1,
    explanation: "After Ungoliant poisoned the Two Trees, Yavanna and Nienna coaxed one final glowing flower and fruit.",
    source: "Chapter XI · Part 3B",
  },
  {
    q: "How many times did High King Fingolfin wound Morgoth in single combat?",
    options: ["Three times", "Five times", "Seven times", "Nine times"],
    answer: 2,
    explanation: "With his icy blade Ringil, Fingolfin wounded Morgoth seven times and hewed his foot, leaving him lame forever.",
    source: "Quenta Silmarillion · Part IV",
  },
  {
    q: "In Letter #246, what did Tolkien say would happen if Gandalf claimed the One Ring?",
    options: ["He would destroy it safely", "He would become a self-righteous tyrant even more terrible than Sauron", "He would vanish into the Void", "He would give it to Galadriel"],
    answer: 1,
    explanation: "Tolkien wrote that Gandalf as Ring-Lord would make 'good' detestable by forcing obedience through moral tyranny.",
    source: "Letters of J.R.R. Tolkien #246",
  },
];

export interface HouseResult {
  id: string;
  name: string;
  motto: string;
  color: string;
  desc: string;
  merchTitle: string;
  merchImage: string;
  merchUrl: string;
  youtubeId: string;
  youtubeLabel: string;
}

export const HOUSE_RESULTS: Record<string, HouseResult> = {
  feanor: {
    id: "feanor",
    name: "House of Fëanor",
    motto: "Spirit of Fire · Unyielding Genius",
    color: "#F59E0B",
    desc: "Passionate, fiercely creative, and unwilling to bow to limits. You value mastery and legacy above comfort — though your fire can burn dangerously bright.",
    merchTitle: "The Flame Imperishable — Heavyweight Tee",
    merchImage: "/images/merch_feanor.jpg",
    merchUrl: "https://shop.chroniclesofarda.com/collections/apparel-hoodies",
    youtubeId: "NFRji8Hzvq4",
    youtubeLabel: "Watch Part 2B: Fëanor & The Silmarils",
  },
  fingolfin: {
    id: "fingolfin",
    name: "House of Fingolfin",
    motto: "Steadfast Courage · Even Against a God",
    color: "#60A5FA",
    desc: "Loyal, unbreakable, and resolute in the darkest winter. When others burn the ships, you lead your people across the Grinding Ice and never abandon your oath to those you protect.",
    merchTitle: "High King of the Starlit Shield — Hoodie",
    merchImage: "/images/merch_hoodie.jpg",
    merchUrl: "https://shop.chroniclesofarda.com/collections/apparel-hoodies",
    youtubeId: "J90DeyDUs5Q",
    youtubeLabel: "Watch Part 3A: Crossing the Helcaraxë",
  },
  galadriel: {
    id: "galadriel",
    name: "House of Finarfin (Galadriel)",
    motto: "Golden Light · Far-Sighted Wisdom",
    color: "#E8C97A",
    desc: "Perceptive, regal, and patient across millennia. You see through pride and deception early, build sanctuaries of enduring beauty, and know when to say no to temptation.",
    merchTitle: "Lady of Golden Light — Fine Art Tee",
    merchImage: "/images/merch_galadriel.jpg",
    merchUrl: "https://shop.chroniclesofarda.com/collections/apparel-hoodies",
    youtubeId: "-5O4ggfSyQU",
    youtubeLabel: "Watch Part 2A: Awakening & Eldamar",
  },
  valar: {
    id: "valar",
    name: "Council of Valinor & The Istari",
    motto: "Pity, Music & Cosmic Patience",
    color: "#34D399",
    desc: "Like Olórin (Gandalf) and Yavanna, you prefer counsel, empathy, and quiet resilience over brute domination — knowing true victory grows slowly like the Two Trees.",
    merchTitle: "The Two Trees — Panoramic Desk Mat",
    merchImage: "/images/merch_deskmat.jpg",
    merchUrl: "https://shop.chroniclesofarda.com/collections/mugs-desk-mats-fine-art",
    youtubeId: "miHy96FETiU",
    youtubeLabel: "Watch: Gandalf's Secret Origin",
  },
  shadow: {
    id: "shadow",
    name: "Shadow of Angband",
    motto: "Ambition Beyond the Music",
    color: "#EF4444",
    desc: "Drawn to forbidden power, towering scale, and breaking the rules of the world. You respect raw force and unforgettable villains — from Morgoth's Iron Crown to the Balrogs.",
    merchTitle: "Lord of the Obsidian Crown — Hoodie",
    merchImage: "/images/merch_melkor.jpg",
    merchUrl: "https://shop.chroniclesofarda.com/collections/apparel-hoodies",
    youtubeId: "yaSCRJJ5kic",
    youtubeLabel: "Watch: Before Sauron — Morgoth Explained",
  },
};

export const HOUSE_QUIZ_QUESTIONS = [
  {
    q: "The Two Trees have died and the Valar ask you to surrender your greatest life's work — the Silmarils — to heal the world. What do you do?",
    choices: [
      { label: "Never. This work can only be made once — not even gods may take it.", house: "feanor" },
      { label: "Surrender them immediately if it restores light for everyone.", house: "valar" },
      { label: "Negotiate a binding oath to safeguard my people first.", house: "fingolfin" },
      { label: "Hide them away where no power — Light or Dark — can claim them.", house: "galadriel" },
    ],
  },
  {
    q: "Your ally betrays you and burns the ships across the sea, leaving you stranded at the edge of the frozen Helcaraxë.",
    choices: [
      { label: "March across the Grinding Ice anyway — my people will not be broken.", house: "fingolfin" },
      { label: "See the doom ahead and forge my own independent path.", house: "galadriel" },
      { label: "Seek counsel, patience, and mercy rather than vengeance.", house: "valar" },
      { label: "Turn that betrayal into fuel to seize absolute dominion.", house: "shadow" },
    ],
  },
  {
    q: "Which relic of Arda calls to your spirit most strongly?",
    choices: [
      { label: "A Silmaril burning with unrepeatable crafted light", house: "feanor" },
      { label: "Ringil, the icy blade that challenged a fallen god", house: "fingolfin" },
      { label: "Nenya, Ring of Adamant preserving timeless beauty", house: "galadriel" },
      { label: "The Iron Crown & the Flame Imperishable", house: "shadow" },
    ],
  },
  {
    q: "In the Great Music of Creation, what role do you naturally play?",
    choices: [
      { label: "Weaving subtle, deeply compassionate melodies that heal sorrow", house: "valar" },
      { label: "Inventing a bold, blazing theme no one has ever heard before", house: "feanor" },
      { label: "Holding the steady, unbreakable rhythm when chaos erupts", house: "fingolfin" },
      { label: "Shattering the harmony to hear my own voice above all others", house: "shadow" },
    ],
  },
  {
    q: "If offered the One Ring in secret, what is your honest first thought?",
    choices: [
      { label: "I would pass the test — I refuse to become a tyrant.", house: "galadriel" },
      { label: "I dare not even touch it; give it to the humblest heart.", house: "valar" },
      { label: "I could study its craft and forge something even greater.", house: "feanor" },
      { label: "Finally — the power to reshape the entire world to my will.", house: "shadow" },
    ],
  },
];
