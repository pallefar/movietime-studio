export type LanguageId =
  | "quenya"
  | "sindarin"
  | "khuzdul"
  | "adunaic"
  | "black-speech"
  | "rohirric"
  | "entish"
  | "westron";

export interface LexiconEntry {
  word: string;
  phonetic: string;
  speech: string;
  meaning: string;
  language: LanguageId;
  literal?: string;
  source: string;
}

export type ExerciseType = "multiple-choice" | "word-bank" | "match-pairs" | "listen-choice";

export interface LanguageExercise {
  id: string;
  type: ExerciseType;
  prompt: string;
  phrase?: string;
  phonetic?: string;
  speech?: string;
  options?: string[];
  correctOption?: number;
  wordBank?: string[];
  correctTokens?: string[];
  pairs?: Array<{ left: string; right: string }>;
  grammarNote: string;
}

export interface LanguageUnit {
  id: string;
  title: string;
  subtitle: string;
  xpReward: number;
  exercises: LanguageExercise[];
}

export interface ArdaLanguage {
  id: LanguageId;
  name: string;
  nativeName: string;
  scriptBadge: string;
  speakers: string;
  realWorldInspiration: string;
  difficulty: "Beginner" | "Intermediate" | "Master";
  accent: string;
  overview: string;
  signaturePhrase: string;
  signatureMeaning: string;
  units: LanguageUnit[];
}

export const ARDA_LANGUAGES: ArdaLanguage[] = [
  {
    id: "quenya",
    name: "Quenya",
    nativeName: "Quenya (High-Elven)",
    scriptBadge: "Tengwar · Classical Mode",
    speakers: "Vanyar, Noldor of Valinor, Loremasters of Gondor",
    realWorldInspiration: "Finnish, Latin & Greek",
    difficulty: "Beginner",
    accent: "#E8C97A",
    overview:
      "The ancient 'Elvish Latin' spoken beneath the Two Trees of Valinor and preserved by Exiled Noldor like Fëanor, Galadriel, and Elrond for ceremony, poetry, and high lore.",
    signaturePhrase: "Elen síla lúmenn' omentielvo",
    signatureMeaning: "A star shines on the hour of our meeting",
    units: [
      {
        id: "quenya-u1",
        title: "Unit 1 · Greetings Beneath the Stars",
        subtitle: "Say hello, farewell & speak the iconic Elven starlight greeting",
        xpReward: 60,
        exercises: [
          {
            id: "q1-1",
            type: "listen-choice",
            prompt: "Listen to this iconic Quenya greeting spoken by Frodo to Gildor:",
            phrase: "Elen síla lúmenn' omentielvo",
            phonetic: "EH-len SEE-lah LOO-men oh-men-tee-EL-voh",
            speech: "Eh len see lah loo men oh men tee el voh",
            options: [
              "A star shines on the hour of our meeting",
              "May the Two Trees bloom forever",
              "Speak friend and enter the gates",
              "Farewell until the end of the world",
            ],
            correctOption: 0,
            grammarNote: "'Elen' = star, 'síla' = shines, 'lúmenna' = upon the hour, 'omentielvo' = of our meeting.",
          },
          {
            id: "q1-2",
            type: "multiple-choice",
            prompt: "How do you say 'Farewell' in Quenya (the title of Galadriel's lament)?",
            phrase: "Namárië",
            phonetic: "nah-MAH-ree-eh",
            speech: "Nah mah ree eh",
            options: ["Good morning", "Farewell / Be well", "Star-kindler", "Dark Enemy"],
            correctOption: 1,
            grammarNote: "Final 'ë' in Quenya is ALWAYS pronounced ('eh'). 'Namárië' literally wishes 'be in goodness'.",
          },
          {
            id: "q1-3",
            type: "word-bank",
            prompt: "Assemble the Quenya phrase for 'A star shines on our meeting':",
            wordBank: ["Elen", "síla", "lúmenn'", "omentielvo", "Morgoth", "Aiya"],
            correctTokens: ["Elen", "síla", "lúmenn'", "omentielvo"],
            grammarNote: "Quenya places the subject ('Elen') before the verb ('síla'), just like English!",
          },
          {
            id: "q1-4",
            type: "match-pairs",
            prompt: "Match each foundational Quenya word to its English meaning:",
            pairs: [
              { left: "Elen", right: "Star" },
              { left: "Aiya", right: "Hail!" },
              { left: "Calma", right: "Light / Lamp" },
              { left: "Nórë", right: "Land / People" },
            ],
            grammarNote: "Notice 'Nórë' inside 'Númenórë' (Númenor = West-land) and 'Valinórë' (Valinor = Land of the Valar)!",
          },
        ],
      },
      {
        id: "quenya-u2",
        title: "Unit 2 · Cosmic Lore & Silmaril Roots",
        subtitle: "Decode Eru Ilúvatar, Ainulindalë, Silmarils & Quenya plurals",
        xpReward: 75,
        exercises: [
          {
            id: "q2-1",
            type: "multiple-choice",
            prompt: "In Quenya, what does 'Aiya Eärendil elenion ancalima!' mean?",
            phrase: "Aiya Eärendil elenion ancalima!",
            phonetic: "EYE-yah eh-AH-ren-dil eh-LEH-nee-on ahn-kah-LEE-mah",
            speech: "Eye yah eh ah ren dil eh leh nee on ahn kah lee mah",
            options: [
              "Hail Eärendil, brightest of stars!",
              "Beware the Shadow of Angband!",
              "Give us the light of the Sun!",
              "Sing the Music of the Ainur!",
            ],
            correctOption: 0,
            grammarNote: "Frodo cried this in Shelob's lair! 'Ancalima' = brightest (from 'calima' = bright + superlative 'an-').",
          },
          {
            id: "q2-2",
            type: "multiple-choice",
            prompt: "What single Quenya word did Eru Ilúvatar speak to bring the universe into existence?",
            phrase: "Eä!",
            phonetic: "EH-ah",
            speech: "Eh ah",
            options: ["Mellon (Friend)", "Eä (Let these things Be!)", "Silma (Crystal)", "Varda (Sublime)"],
            correctOption: 1,
            grammarNote: "'Eä' is both the command 'Let these things Be!' and the Quenya name for the entire Material Universe.",
          },
          {
            id: "q2-3",
            type: "match-pairs",
            prompt: "Match the iconic Quenya elements from The Silmarillion:",
            pairs: [
              { left: "Anar", right: "The Sun" },
              { left: "Isil", right: "The Moon" },
              { left: "Silma", right: "Shining Crystal" },
              { left: "Fëa", right: "Spirit / Soul" },
            ],
            grammarNote: "Now you can decode 'Fëanor' = Fëa (Spirit) + nár (Fire) = 'Spirit of Fire', and 'Isildur' = Servant of the Moon!",
          },
        ],
      },
    ],
  },
  {
    id: "sindarin",
    name: "Sindarin",
    nativeName: "Edhellen (Grey-Elven)",
    scriptBadge: "Tengwar · Mode of Beleriand",
    speakers: "Elves of Doriath, Rivendell, Lothlórien, Mirkwood & Rangers",
    realWorldInspiration: "Welsh (Celtic consonant mutations)",
    difficulty: "Beginner",
    accent: "#60A5FA",
    overview:
      "The everyday living Elvish tongue spoken across Middle-earth from King Thingol's Doriath to Aragorn, Legolas, and Arwen — famous for its melodic Welsh-style soft mutations.",
    signaturePhrase: "Mae govannen, mellon!",
    signatureMeaning: "Well met, friend!",
    units: [
      {
        id: "sindarin-u1",
        title: "Unit 1 · Gates of Moria & Everyday Elvish",
        subtitle: "Master 'Mellon', 'Mae govannen', and Rivendell greetings",
        xpReward: 60,
        exercises: [
          {
            id: "s1-1",
            type: "listen-choice",
            prompt: "Listen to this warm Sindarin greeting used across Rivendell and Lothlórien:",
            phrase: "Mae govannen!",
            phonetic: "MY go-VAHN-nen",
            speech: "My go vahn nen",
            options: ["Well met!", "Fly, you fools!", "The dark fire will not avail", "Long live the King!"],
            correctOption: 0,
            grammarNote: "'Mae' = well, 'govannen' = met (past participle of 'govad-' = to meet).",
          },
          {
            id: "s1-2",
            type: "multiple-choice",
            prompt: "Which Sindarin word opened the West-gate of Moria ('Pedo mellon a minno')?",
            phrase: "Pedo mellon a minno",
            phonetic: "PEH-doh MEL-lon ah MIN-noh",
            speech: "Peh doh mel lon ah min noh",
            options: ["Annon (Gate)", "Mellon (Friend)", "Durin (Dwarf)", "Celeb (Silver)"],
            correctOption: 1,
            grammarNote: "'Pedo' (Speak) + 'mellon' (friend) + 'a' (and) + 'minno' (enter) — Celebrimbor's inscription was a welcome, not a riddle!",
          },
          {
            id: "s1-3",
            type: "word-bank",
            prompt: "Build the famous Moria Door inscription ('Speak friend and enter'):",
            wordBank: ["Pedo", "mellon", "a", "minno", "Mordor", "daro"],
            correctTokens: ["Pedo", "mellon", "a", "minno"],
            grammarNote: "Adding '-o' turns a Sindarin verb stem into a command: 'ped-' (speak) → 'pedo!', 'minn-' (enter) → 'minno!'",
          },
          {
            id: "s1-4",
            type: "match-pairs",
            prompt: "Match these everyday Sindarin words hidden inside Middle-earth place names:",
            pairs: [
              { left: "Mor", right: "Dark / Black" },
              { left: "Dor", right: "Land" },
              { left: "Minas", right: "Tower" },
              { left: "Amon", right: "Hill" },
            ],
            grammarNote: "Now you can read half the map of Middle-earth! Mordor = Dark Land; Minas Tirith = Tower of Guard; Amon Hen = Hill of the Eye!",
          },
        ],
      },
      {
        id: "sindarin-u2",
        title: "Unit 2 · Hymn to Elbereth & Soft Mutation",
        subtitle: "Unlock Welsh-inspired sound shifts and the Star-Queen's song",
        xpReward: 75,
        exercises: [
          {
            id: "s2-1",
            type: "multiple-choice",
            prompt: "Who are the Elves praising in 'A Elbereth Gilthoniel!'?",
            phrase: "A Elbereth Gilthoniel!",
            phonetic: "ah el-BEH-reth gil-THON-ee-el",
            speech: "Ah el beh reth gil thon ee el",
            options: [
              "Varda, Star-Kindler Queen of the Valar",
              "Galadriel, Lady of Lothlórien",
              "Lúthien Tinúviel",
              "Yavanna, Giver of Fruits",
            ],
            correctOption: 0,
            grammarNote: "'Elbereth' = Star-Queen, 'Gilthoniel' = Star-Kindler — the Sindarin titles of Varda, whom even the Nazgûl feared!",
          },
          {
            id: "s2-2",
            type: "multiple-choice",
            prompt: "Why does 'p' in 'Perian' (Halfling) soften to 'b' in 'i Berian' (the Halfling)?",
            options: [
              "Sindarin Lenition (soft mutation after the article 'i', inspired by Welsh)",
              "It is a spelling error by Bilbo",
              "Because it became plural",
              "It was borrowed from Dwarvish",
            ],
            correctOption: 0,
            grammarNote: "Just like Welsh, Sindarin softens initial consonants (p→b, t→d, c→g) after certain words like 'i' (the) — making it flow smoothly!",
          },
        ],
      },
    ],
  },
  {
    id: "khuzdul",
    name: "Khuzdul",
    nativeName: "Khuzdul (Dwarvish)",
    scriptBadge: "Angerthas Cirth Runes",
    speakers: "Durin's Folk, Seven Houses of the Dwarves (Taught by Aulë)",
    realWorldInspiration: "Hebrew & Arabic (Semitic triconsonantal roots)",
    difficulty: "Intermediate",
    accent: "#F59E0B",
    overview:
      "The fiercely guarded secret language crafted by Aulë the Smith for the Dwarves. Built on stony 3-consonant roots (like K-Z-D for 'Dwarf' and B-R-Z for 'Red') rarely taught to outsiders.",
    signaturePhrase: "Baruk Khazâd! Khazâd ai-mênu!",
    signatureMeaning: "Axes of the Dwarves! The Dwarves are upon you!",
    units: [
      {
        id: "khuzdul-u1",
        title: "Unit 1 · Battle Cries & Halls of Stone",
        subtitle: "Learn Gimli's war cry and decode Khazad-dûm",
        xpReward: 70,
        exercises: [
          {
            id: "k1-1",
            type: "listen-choice",
            prompt: "Hear Gimli's thunderous Dwarvish battle cry at Helm's Deep:",
            phrase: "Baruk Khazâd! Khazâd ai-mênu!",
            phonetic: "bah-ROOK kah-ZAHD! kah-ZAHD eye-MEH-noo!",
            speech: "Bah rook kah zahd, kah zahd eye meh noo",
            options: [
              "Axes of the Dwarves! The Dwarves are upon you!",
              "Gold beneath the Lonely Mountain!",
              "Forged by Aulë in secret!",
              "Awake, Durin the Deathless!",
            ],
            correctOption: 0,
            grammarNote: "'Baruk' = axes (from root B-R-K), 'Khazâd' = Dwarves (root K-Z-D), 'ai-mênu' = are upon you!",
          },
          {
            id: "k1-2",
            type: "word-bank",
            prompt: "Assemble the iconic battle cry 'Axes of the Dwarves! The Dwarves are upon you!':",
            wordBank: ["Baruk", "Khazâd!", "Khazâd", "ai-mênu!", "Zirakzigil"],
            correctTokens: ["Baruk", "Khazâd!", "Khazâd", "ai-mênu!"],
            grammarNote: "Khuzdul uses consonant skeletons filled with vowels — just like Hebrew & Arabic! K-Z-D gives Khuzdul & Khazâd.",
          },
          {
            id: "k1-3",
            type: "match-pairs",
            prompt: "Match these genuine Khuzdul geographical names around Moria:",
            pairs: [
              { left: "Khazad-dûm", right: "Mansion of the Dwarves" },
              { left: "Kheled-zâram", right: "Mirrormere (Glass-lake)" },
              { left: "Barazinbar", right: "Redhorn (Caradhras)" },
              { left: "Zirakzigil", right: "Silvertine (Celebdil)" },
            ],
            grammarNote: "Dwarves kept their personal 'inner names' completely secret — even on their tombs! 'Gimli' & 'Thorin' are actually Northern Mannish names.",
          },
        ],
      },
    ],
  },
  {
    id: "adunaic",
    name: "Adûnaic",
    nativeName: "Adûnaic (Númenórean)",
    scriptBadge: "Tengwar · Númenórean Mode",
    speakers: "Kings & Mariners of Númenor (Elros → Ar-Pharazôn)",
    realWorldInspiration: "Semitic & Ancient Mediterranean inflection",
    difficulty: "Intermediate",
    accent: "#C8A253",
    overview:
      "The proud imperial speech of the Star Island of Númenor — direct ancestor of Westron (the Common Speech) and heard in majestic royal titles like Ar-Pharazôn and Akallabêth.",
    signaturePhrase: "Akallabêth — The Downfallen",
    signatureMeaning: "Númenor swallowed by the Great Sea",
    units: [
      {
        id: "adunaic-u1",
        title: "Unit 1 · Kings of the Star Island",
        subtitle: "Decode 'Akallabêth', 'Ar-Pharazôn' & 'Adûn'",
        xpReward: 70,
        exercises: [
          {
            id: "a1-1",
            type: "multiple-choice",
            prompt: "What does the Adûnaic title 'Akallabêth' (Section IV of The Silmarillion) literally mean?",
            phrase: "Akallabêth",
            phonetic: "ah-kahl-lah-BETH",
            speech: "Ah kahl lah beth",
            options: ["She That Hath Fallen (The Downfallen)", "The Golden Fleet", "The Straight Road", "The White Tree"],
            correctOption: 0,
            grammarNote: "The Quenya equivalent is 'Atalantë' — Tolkien's intentional mythic echo of Atlantis!",
          },
          {
            id: "a1-2",
            type: "match-pairs",
            prompt: "Match each Adûnaic root from the Second Age:",
            pairs: [
              { left: "Adûn", right: "West" },
              { left: "Ar-", right: "King / Royal" },
              { left: "Pharaz", right: "Gold" },
              { left: "Bêth", right: "Speech / Expression" },
            ],
            grammarNote: "So 'Ar-Pharazôn' literally means 'The Golden King' — the last proud ruler of Númenor deceived by Sauron!",
          },
        ],
      },
    ],
  },
  {
    id: "black-speech",
    name: "Black Speech",
    nativeName: "Burzum-ishi (Mordor)",
    scriptBadge: "Cursive Angband Tengwar",
    speakers: "Sauron, the Nazgûl, Olog-hai & Captains of Barad-dûr",
    realWorldInspiration: "Hurrian & harsh agglutinative phonetic design",
    difficulty: "Intermediate",
    accent: "#EF4444",
    overview:
      "The artificial dark tongue invented by Sauron during the Second Age to unify all his servants — famously engraved in fiery cursive Tengwar upon the One Ring itself.",
    signaturePhrase: "Ash nazg durbatulûk, ash nazg gimbatul",
    signatureMeaning: "One Ring to rule them all, One Ring to find them",
    units: [
      {
        id: "bs-u1",
        title: "Unit 1 · The Ring Verse Decoded",
        subtitle: "Translate every morpheme of the One Ring inscription",
        xpReward: 80,
        exercises: [
          {
            id: "bs1-1",
            type: "listen-choice",
            prompt: "Listen to the chilling opening of the One Ring inscription:",
            phrase: "Ash nazg durbatulûk",
            phonetic: "AHSH NAHZG door-bah-too-LOOK",
            speech: "Ahsh nahzg door bah too look",
            options: [
              "One Ring to rule them all",
              "In the darkness bind them",
              "Morgoth returns from the Void",
              "Nine for Mortal Men",
            ],
            correctOption: 0,
            grammarNote: "'Ash' = one, 'nazg' = ring (also in 'Nazgûl' = Ring-wraith!), 'durb-' = rule, '-at' = to, '-ul' = them, '-ûk' = all!",
          },
          {
            id: "bs1-2",
            type: "word-bank",
            prompt: "Assemble the final chilling line ('And in the darkness bind them'):",
            wordBank: ["agh", "burzum-ishi", "krimpatul", "ash", "nazg"],
            correctTokens: ["agh", "burzum-ishi", "krimpatul"],
            grammarNote: "'Agh' = and, 'burzum' = darkness, '-ishi' = in, 'krimp-' = bind, '-at-ul' = to them. Pure agglutinative grammar!",
          },
          {
            id: "bs1-3",
            type: "match-pairs",
            prompt: "Match each Black Speech root:",
            pairs: [
              { left: "Ash", right: "One" },
              { left: "Nazg", right: "Ring" },
              { left: "Burzum", right: "Darkness" },
              { left: "Ghâsh", right: "Fire" },
            ],
            grammarNote: "Orcs of the Third Age spoke corrupted dialects of Black Speech — 'ghâsh' (fire) is what the Moria Orcs shouted!",
          },
        ],
      },
    ],
  },
  {
    id: "rohirric",
    name: "Rohirric",
    nativeName: "Rohan Tongue (Old English Style)",
    scriptBadge: "Runic & Westron Script",
    speakers: "Riders of the Mark, Théoden, Éowyn & Éomer",
    realWorldInspiration: "Old English (Mercian Anglo-Saxon)",
    difficulty: "Beginner",
    accent: "#34D399",
    overview:
      "Because Rohirric stood in the same historical relationship to Westron as Old English does to Modern English, Tolkien translated all Rohan names and war cries into heroic Anglo-Saxon!",
    signaturePhrase: "Westu Théoden hál!",
    signatureMeaning: "Be thou hale (well), King Théoden!",
    units: [
      {
        id: "rohirric-u1",
        title: "Unit 1 · Hall of Meduseld & Riders of the Mark",
        subtitle: "Learn King Théoden's greetings and horse-lord roots",
        xpReward: 65,
        exercises: [
          {
            id: "r1-1",
            type: "listen-choice",
            prompt: "Listen to Éomer's loyal salute to King Théoden:",
            phrase: "Westu Théoden hál!",
            phonetic: "WES-too THEH-oh-den HAHL",
            speech: "Wes too Theh oh den hahl",
            options: [
              "Be thou well / Hail King Théoden!",
              "Ride to ruin and the world's ending!",
              "Where now the horse and the rider?",
              "The beacons of Gondor are lit!",
            ],
            correctOption: 0,
            grammarNote: "'Westu hál' is authentic Old English ('wes þū hāl' = be whole/hale) — the ancestor of 'wassail'!",
          },
          {
            id: "r1-2",
            type: "match-pairs",
            prompt: "Decode the Old English roots hidden in Rohan's names:",
            pairs: [
              { left: "Éo- (Éowyn / Éomer)", right: "Horse" },
              { left: "Théoden", right: "Leader of a People (King)" },
              { left: "Meduseld", right: "Mead-Hall" },
              { left: "Simbelmynë", right: "Evermind (White Flower)" },
            ],
            grammarNote: "Even 'Shadowfax' comes from Old English 'sceadu-feax' (shadow-coat/mane)!",
          },
        ],
      },
    ],
  },
  {
    id: "entish",
    name: "Entish",
    nativeName: "Old Entish (Forest Song)",
    scriptBadge: "Unwritten · Living Vocal Symphony",
    speakers: "Treebeard (Fangorn) & the Shepherds of the Trees",
    realWorldInspiration: "Slow rhythmic musical agglutination",
    difficulty: "Master",
    accent: "#10B981",
    overview:
      "Awakened by the Elves after Yavanna's prayer in the Years of the Trees: an unhurried, resonant language where a single name tells the entire life story of a hill or tree.",
    signaturePhrase: "Taurelilómëa-tumbalemorna Tumbaletaurëa Lómëanor",
    signatureMeaning: "There is a black shadow in the deep dales of the forest",
    units: [
      {
        id: "entish-u1",
        title: "Unit 1 · Never Be Hasty (Treebeard's Speech)",
        subtitle: "Understand Entish storytelling compounds & Quenya roots",
        xpReward: 75,
        exercises: [
          {
            id: "e1-1",
            type: "multiple-choice",
            prompt: "Why did Treebeard say his real Entish name takes hours to speak?",
            options: [
              "An Entish name grows continuously — it tells the complete history of the person or thing",
              "Ents forget vowels easily",
              "It must be sung backward",
              "It uses Dwarvish runes",
            ],
            correctOption: 0,
            grammarNote: "Treebeard warned Merry & Pippin: 'Real names tell you the story of the things they belong to in my language!'",
          },
          {
            id: "e1-2",
            type: "multiple-choice",
            prompt: "What does Treebeard's poetic Elvish-Entish greeting 'a-lalla-lalla-rumba-kamanda-lindor-burúmë' express?",
            options: [
              "A slow, resonant forest-rumble greeting the hills & woods",
              "A command to march on Mordor",
              "The name of Saruman's tower",
              "A Hobbit dinner recipe",
            ],
            correctOption: 0,
            grammarNote: "No mortal throat could truly replicate Old Entish — Tolkien described it as deep woodwind harmonics!",
          },
        ],
      },
    ],
  },
  {
    id: "westron",
    name: "Westron & Hobbitish",
    nativeName: "Adûni / Sôval Phârë (Common Speech)",
    scriptBadge: "Tengwar · Common Mode",
    speakers: "Hobbits of the Shire, Men of Gondor, Bree & Eriador",
    realWorldInspiration: "Modern English (Tolkien's 'translation' device)",
    difficulty: "Beginner",
    accent: "#A78BFA",
    overview:
      "Tolkien framed The Hobbit and LOTR as translations from the Red Book of Westmarch! Discover the REAL in-universe Westron names of Frodo, Sam, Merry, Pippin, and Rivendell.",
    signaturePhrase: "Maura Labingi & Banazîr Galbasi",
    signatureMeaning: "The true Westron names of Frodo Baggins & Samwise Gamgee!",
    units: [
      {
        id: "westron-u1",
        title: "Unit 1 · The Secret True Names of the Hobbits",
        subtitle: "Uncover Tolkien's Appendix F linguistic twist",
        xpReward: 65,
        exercises: [
          {
            id: "w1-1",
            type: "multiple-choice",
            prompt: "In Tolkien's Appendix F, what was Frodo Baggins's ACTUAL in-universe Westron name before 'translation' into English?",
            phrase: "Maura Labingi",
            phonetic: "MOW-rah lah-BIN-gee",
            speech: "Mow rah lah bin gee",
            options: ["Maura Labingi", "Kalimac Brandagamba", "Razanur Tûk", "Kuduk"],
            correctOption: 0,
            grammarNote: "'Maura' meant 'wise/experienced' (like Old English 'frōd' → Frodo!), and 'Labingi' came from 'laban' (bag → Baggins)!",
          },
          {
            id: "w1-2",
            type: "match-pairs",
            prompt: "Match each Hobbit to their authentic Westron name from Appendix F:",
            pairs: [
              { left: "Maura Labingi", right: "Frodo Baggins" },
              { left: "Banazîr Galbasi", right: "Samwise Gamgee" },
              { left: "Kalimac Brandagamba", right: "Meriadoc Brandybuck" },
              { left: "Karningul", right: "Rivendell (Imladris)" },
            ],
            grammarNote: "Even 'Hobbit' is Tolkien's translation of Westron 'Kuduk' (from ancient 'kûd-dûkan' = hole-dweller)!",
          },
        ],
      },
    ],
  },
];

export const ARDA_LEXICON: LexiconEntry[] = [
  { word: "Elen síla lúmenn' omentielvo", phonetic: "EH-len SEE-lah LOO-men oh-men-tee-EL-voh", speech: "Eh len see lah loo men oh men tee el voh", meaning: "A star shines on the hour of our meeting", language: "quenya", literal: "star + shines + hour-upon + meeting-of-us", source: "Fellowship of the Ring" },
  { word: "Namárië", phonetic: "nah-MAH-ree-eh", speech: "Nah mah ree eh", meaning: "Farewell (Be well)", language: "quenya", literal: "na (be) + márë (goodness)", source: "Galadriel's Lament · LOTR" },
  { word: "Eä!", phonetic: "EH-ah", speech: "Eh ah", meaning: "Let these things Be! / The Universe", language: "quenya", literal: "imperative of 'to be'", source: "Ainulindalë · Part 1A" },
  { word: "Fëanor (Fëanáro)", phonetic: "FEH-ah-nor", speech: "Feh ah nor", meaning: "Spirit of Fire", language: "quenya", literal: "fëa (spirit) + nár (fire)", source: "The Silmarillion · Part 2B" },
  { word: "Silmaril", phonetic: "SIL-mah-ril", speech: "Sil mah ril", meaning: "Radiance of Pure Crystal", language: "quenya", literal: "silma (crystal) + ril (brilliance)", source: "The Silmarillion · Part 2B" },
  { word: "Aiya", phonetic: "EYE-yah", speech: "Eye yah", meaning: "Hail! / Behold!", language: "quenya", source: "The Two Towers" },
  { word: "Valaraukar", phonetic: "vah-lah-ROW-kar", speech: "Vah lah row kar", meaning: "Demons of Might (Balrogs)", language: "quenya", literal: "vala (power) + rauko (demon)", source: "Valaquenta · Part 1A" },
  { word: "Olórin", phonetic: "oh-LOH-rin", speech: "Oh loh rin", meaning: "Dreamer / Vision-giver (Gandalf)", language: "quenya", literal: "olos (fair dream/vision)", source: "Valaquenta & Letter #156" },
  { word: "Mae govannen", phonetic: "MY go-VAHN-nen", speech: "My go vahn nen", meaning: "Well met!", language: "sindarin", literal: "mae (well) + govannen (met)", source: "Fellowship of the Ring" },
  { word: "Mellon", phonetic: "MEL-lon", speech: "Mel lon", meaning: "Friend", language: "sindarin", source: "Doors of Durin · Moria" },
  { word: "Pedo mellon a minno", phonetic: "PEH-doh MEL-lon ah MIN-noh", speech: "Peh doh mel lon ah min noh", meaning: "Speak friend and enter", language: "sindarin", literal: "speak + friend + and + enter", source: "Fellowship of the Ring" },
  { word: "Elbereth Gilthoniel", phonetic: "el-BEH-reth gil-THON-ee-el", speech: "El beh reth gil thon ee el", meaning: "Star-Queen, Star-Kindler (Varda)", language: "sindarin", literal: "êl (star) + bereth (queen)", source: "Hymn of the Elves · LOTR" },
  { word: "Mordor", phonetic: "MOR-dor", speech: "Mor dor", meaning: "The Black Land", language: "sindarin", literal: "mor (dark/black) + dor (land)", source: "The Silmarillion & LOTR" },
  { word: "Lothlórien", phonetic: "loth-LOH-ree-en", speech: "Loth loh ree en", meaning: "Dreamflower", language: "sindarin", literal: "loth (blossom) + lórien (dream)", source: "Fellowship of the Ring" },
  { word: "Gondolin", phonetic: "GON-doh-lin", speech: "Gon doh lin", meaning: "Hidden Rock / Heart of Hidden Rock", language: "sindarin", literal: "gond (stone) + dolen (hidden)", source: "The Fall of Gondolin" },
  { word: "Baruk Khazâd!", phonetic: "bah-ROOK kah-ZAHD", speech: "Bah rook kah zahd", meaning: "Axes of the Dwarves!", language: "khuzdul", literal: "baruk (axes) + Khazâd (Dwarves)", source: "Return of the King · App. F" },
  { word: "Khazâd ai-mênu!", phonetic: "kah-ZAHD eye-MEH-noo", speech: "Kah zahd eye meh noo", meaning: "The Dwarves are upon you!", language: "khuzdul", source: "Battle of Helm's Deep" },
  { word: "Khazad-dûm", phonetic: "kah-zahd-DOOM", speech: "Kah zahd doom", meaning: "Mansion / Delving of the Dwarves", language: "khuzdul", literal: "Khazad (Dwarves) + dûm (halls)", source: "The Silmarillion & LOTR" },
  { word: "Kheled-zâram", phonetic: "KEH-led ZAH-rahm", speech: "Keh led zah rahm", meaning: "Mirrormere (Glass-lake)", language: "khuzdul", literal: "kheled (glass) + zâram (pool)", source: "Fellowship of the Ring" },
  { word: "Akallabêth", phonetic: "ah-kahl-lah-BETH", speech: "Ah kahl lah beth", meaning: "The Downfallen (Númenor)", language: "adunaic", source: "The Silmarillion · Part IV" },
  { word: "Ar-Pharazôn", phonetic: "ar-fah-rah-ZOHN", speech: "Ar fah rah zohn", meaning: "The Golden King", language: "adunaic", literal: "ar (king) + pharaz (gold)", source: "Akallabêth & Fall of Númenor" },
  { word: "Ash nazg durbatulûk", phonetic: "AHSH NAHZG door-bah-too-LOOK", speech: "Ahsh nahzg door bah too look", meaning: "One Ring to rule them all", language: "black-speech", literal: "one + ring + rule-to-them-all", source: "The One Ring Inscription" },
  { word: "Agh burzum-ishi krimpatul", phonetic: "AHG boor-zoom EE-shee krim-pah-TOOL", speech: "Ahg boor zoom ee shee krim pah tool", meaning: "And in the darkness bind them", language: "black-speech", literal: "and + darkness-in + bind-to-them", source: "The One Ring Inscription" },
  { word: "Westu Théoden hál!", phonetic: "WES-too THEH-oh-den HAHL", speech: "Wes too Theh oh den hahl", meaning: "Be thou hale (well), King Théoden!", language: "rohirric", literal: "Old English 'wes þū hāl'", source: "The Two Towers" },
  { word: "Simbelmynë", phonetic: "sim-bel-MOO-neh", speech: "Sim bel moo neh", meaning: "Evermind (White Barrow Flower)", language: "rohirric", literal: "simbel (ever) + mynë (memory)", source: "The Two Towers" },
  { word: "Taurelilómëa-tumbalemorna", phonetic: "tow-reh-lee-LOH-meh-ah", speech: "Tow reh lee loh meh ah", meaning: "Deep-shadowed forest-vale", language: "entish", source: "Treebeard · The Two Towers" },
  { word: "Maura Labingi", phonetic: "MOW-rah lah-BIN-gee", speech: "Mow rah lah bin gee", meaning: "Frodo Baggins (True Westron Name)", language: "westron", literal: "maura (wise) + laban (bag)", source: "LOTR Appendix F" },
  { word: "Banazîr Galbasi", phonetic: "bah-nah-ZEER gahl-BAH-see", speech: "Bah nah zeer gahl bah see", meaning: "Samwise Gamgee (True Westron Name)", language: "westron", literal: "banazîr (halfwise/simple)", source: "LOTR Appendix F" },
];

export interface NameElement {
  id: string;
  label: string;
  quenya: string;
  sindarin: string;
  khuzdul: string;
  meaning: string;
}

export const NAME_ELEMENTS: NameElement[] = [
  { id: "star", label: "Starlight", quenya: "Elen", sindarin: "Gil", khuzdul: "Zirak", meaning: "Star / Silver-gleam" },
  { id: "fire", label: "Flame", quenya: "Nár", sindarin: "Naur", khuzdul: "Baraz", meaning: "Fire / Red Flame" },
  { id: "gold", label: "Golden Light", quenya: "Laurë", sindarin: "Glor", khuzdul: "Pharaz", meaning: "Gold / Radiance" },
  { id: "sea", label: "Great Sea", quenya: "Eär", sindarin: "Gaer", khuzdul: "Zâram", meaning: "Ocean / Deep Water" },
  { id: "wisdom", label: "Wisdom", quenya: "Nólë", sindarin: "Idhren", khuzdul: "Kheled", meaning: "Lore / Clear Sight" },
  { id: "shadow", label: "Twilight", quenya: "Lómë", sindarin: "Dú", khuzdul: "Dûm", meaning: "Dusk / Deep Hall" },
  { id: "song", label: "Music", quenya: "Lindë", sindarin: "Linn", khuzdul: "Buz", meaning: "Song / Resonance" },
  { id: "crown", label: "Sovereign", quenya: "Tár", sindarin: "Aran", khuzdul: "Uzbad", meaning: "High Lord / King" },
];
