export interface ExplainerBlueprintSegment {
  chapterLabel: string;
  headline: string;
  subline: string;
  narration: string;
  quoteText?: string;
  quoteSource?: string;
  sourceTag?: string;
  plateTag?: string;
  ctaBadge?: string;
}

export interface ViralExplainerBlueprint {
  id: string;
  category: "documentary" | "lotr_bridge" | "global_short";
  title: string;
  subtitle: string;
  format: "16x9" | "9x16";
  suggestedDurationMin: number;
  debateQuestion: string;
  tags: string[];
  segments: ExplainerBlueprintSegment[];
}

export const EXPLAINER_LANGUAGES = [
  { code: "en-gb", label: "English (UK · Chronicler)", voice: "bm_george", engine: "Kokoro-82M CPU" },
  { code: "en-gb-female", label: "English (UK · Ethereal)", voice: "bf_emma", engine: "Kokoro-82M CPU" },
  { code: "es-es", label: "Español (España · Alvaro)", voice: "es-ES-AlvaroNeural", engine: "Neural Edge TTS" },
  { code: "es-mx", label: "Español (LATAM · Jorge)", voice: "es-MX-JorgeNeural", engine: "Neural Edge TTS" },
  { code: "pt-br", label: "Português (Brasil · Antonio)", voice: "pt-BR-AntonioNeural", engine: "Neural Edge TTS" },
  { code: "fr-fr", label: "Français (Henri)", voice: "fr-FR-HenriNeural", engine: "Neural Edge TTS" },
  { code: "de-de", label: "Deutsch (Conrad)", voice: "de-DE-ConradNeural", engine: "Neural Edge TTS" },
  { code: "hi-in", label: "हिन्दी (Hindi · Madhur)", voice: "hi-IN-MadhurNeural", engine: "Neural Edge TTS" },
] as const;

export const VIRAL_EXPLAINER_BLUEPRINTS: ViralExplainerBlueprint[] = [
  {
    id: "bp_galadriel_complete",
    category: "documentary",
    title: "The Complete Untold History of Galadriel: From Valinor to the Third Age",
    subtitle: "6-chapter flagship documentary tracing Galadriel across 8,300 years — from the Two Trees & Fëanor's feud to Doriath, Nenya, and the Ring test.",
    format: "16x9",
    suggestedDurationMin: 18,
    debateQuestion: "Was Galadriel's greatest triumph refusing Fëanor in Valinor, or refusing Frodo's Ring 8,000 years later?",
    tags: ["Galadriel", "Lord of the Rings", "The Silmarillion", "Tolkien Lore", "Feanor", "Lothlorien", "Valinor"],
    segments: [
      {
        chapterLabel: "PROLOGUE · THE LAST CHILD OF THE TREES",
        headline: "Older Than the Sun and the Moon",
        subline: "BEFORE THE FIRST SUNRISE · YEARS OF THE TREES 1362",
        sourceTag: "part2a",
        plateTag: "valinor",
        narration:
          "When Frodo Baggins kneels beneath the golden mallorn trees of Lothlórien, he is not merely standing before an Elven queen. He is standing before the last surviving rebel prince of Valinor — a witness older than the Sun, older than the Moon, and older than every human kingdom that has ever risen or fallen in Middle-earth. To understand why Galadriel's test with the One Ring is the quiet climax of eight thousand years of pride and exile, we have to travel back before time itself had days.",
      },
      {
        chapterLabel: "CHAPTER I · THE LIGHT IN HER HAIR",
        headline: "Why Fëanor Begged Her Three Times",
        subline: "TIRION UPON TÚNA · THE SILMARIL ORIGIN",
        sourceTag: "part2b",
        plateTag: "silmarils",
        quoteText: "Even among the Eldar she was accounted beautiful, and her hair was held a marvel unmatched — golden like the gold of Laurelin, touched with the silver of Telperion.",
        quoteSource: "Unfinished Tales · History of Galadriel and Celeborn",
        narration:
          "Born in Tirion to Finarfin and Eärwen, Galadriel was the niece of Fëanor — the greatest craftsman the Elves ever produced. Legend held that her hair captured the blended radiance of both Laurelin and Telperion, the sacred Two Trees of Valinor. Three times Fëanor begged her for a single strand of hair as inspiration for his greatest work. Three times Galadriel looked straight into his burning mind, saw the darkness of possessiveness beneath his brilliance, and refused him coldly. Seven millennia later, when a dusty dwarf named Gimli asked gently for just one hair as a pledge of friendship between Elf and Dwarf, Galadriel gave him three — silently healing the oldest wound in Tolkien's entire mythology.",
      },
      {
        chapterLabel: "CHAPTER II · THE ICE OF HELCARAXË",
        headline: "Pride, Rebellion & the Doom of Mandos",
        subline: "THE FLIGHT OF THE NOLDOR · YEARS OF THE TREES 1495",
        sourceTag: "part3a",
        plateTag: "helcaraxe",
        narration:
          "Galadriel never swore Fëanor's bloodthirsty Oath, and she fought fiercely on the side of her mother's Teleri kin during the Kinslaying at Alqualondë. Yet she did not turn back when the Valar pronounced the Doom of Mandos. Why? Because deep in her heart burned a fierce, royal ambition: she longed to see the wide, unguarded lands of Middle-earth and to rule a realm entirely of her own will. Abandoned when Fëanor burned the swan-ships at Losgar, Galadriel marched with Fingolfin across the screaming, grinding sea-ice of the Helcaraxë — enduring decades of starless cold to reach Beleriand.",
      },
      {
        chapterLabel: "CHAPTER III · APPRENTICE OF AN ANGEL",
        headline: "Doriath & the Wisdom of Melian the Maia",
        subline: "THE FIRST AGE · THOUSAND CAVES OF MENEGROTH",
        sourceTag: "part3b",
        plateTag: "doriath",
        narration:
          "While her brothers Finrod, Angrod, and Aegnor built fortresses and marched into the meat-grinder of Morgoth's wars, Galadriel chose a subtler path. In the enchanted forest kingdom of Doriath she wed Celeborn and became the student and confidante of Melian the Maia — an angelic spirit of the same cosmic order as Gandalf and Sauron. From Melian, Galadriel learned how to weave protective enchantment around an entire land, how to read unspoken malice across leagues of shadow, and how to preserve grace inside a dying world. Everything Lothlórien later became was born in the hidden caverns of Menegroth.",
      },
      {
        chapterLabel: "CHAPTER IV · THE LONG WAR AGAINST SAURON",
        headline: "The Only Mind Sauron Could Never Deceive",
        subline: "SECOND AGE · EREGION & THE RING NENYA",
        sourceTag: "part2b",
        plateTag: "tirion",
        quoteText: "In the end she perceived his mind, and looked upon him with mercy and understanding no longer, but with unyielding defiance.",
        quoteSource: "J.R.R. Tolkien · Letters & Unfinished Tales",
        narration:
          "When Morgoth was finally cast into the Void at the end of the First Age, the Valar offered pardon to the exiled Noldor. Proudly, Galadriel refused to kneel and remained in Middle-earth. Centuries later, when a radiant stranger calling himself Annatar, the Lord of Gifts, arrived in Eregion teaching Celebrimbor how to forge Rings of Power, Galadriel alone saw through the mask. She distrusted Annatar from the first hour, knowing him to be a surviving servant of Angband. When Sauron forged the One Ring in Mount Doom, Celebrimbor entrusted Nenya — the Adamant Ring of Water — to Galadriel. For three thousand years she never wore it while Sauron held the One, yet once it fell into the River Anduin, Nenya's power turned Lothlórien into a timeless echo of Valinor itself.",
      },
      {
        chapterLabel: "CHAPTER V · THE FINAL TEST",
        headline: "I Pass the Test — I Will Diminish",
        subline: "THIRD AGE 3019 · THE MIRROR OF GALADRIEL",
        sourceTag: "part3c",
        plateTag: "vingilot",
        ctaBadge: "ENTER 1K MERCH GIVEAWAY & FREE ART BOOK",
        narration:
          "Now return to that quiet glade beside the Mirror of Galadriel. When Frodo freely offers her the One Ring, every desire that drove her out of Valinor eight thousand years earlier flares up at once: the power to overthrow Sauron, to rule Middle-earth as a radiant, terrible Queen whom all would love and despair. In a single heartbeat, she lets go of eight millennia of pride. 'I pass the test,' she whispers. 'I will diminish, and go into the West, and remain Galadriel.' That single refusal lifted the ancient Ban of the Valar and earned her passage home across the Straight Road. If this chronicle gave you a new way to see Lord of the Rings, subscribe for Part IV of The Silmarillion Illustrated and claim our free 17-page Art Book at chroniclesofarda.com.",
      },
    ],
  },
  {
    id: "bp_gandalf_one_ring",
    category: "lotr_bridge",
    title: "What If Gandalf Had Claimed the One Ring? (Tolkien's Terrifying Answer in Letter #246)",
    subtitle: "High-CTR mainstream LOTR debate essay dissecting Letter #246 — why Ring-Lord Gandalf would have been FAR worse than Sauron.",
    format: "16x9",
    suggestedDurationMin: 9,
    debateQuestion: "Would you rather live under Sauron's brutal iron tyranny, or under Ring-Lord Gandalf's 'righteous' total control?",
    tags: ["Gandalf", "One Ring", "Tolkien Letter 246", "Lord of the Rings", "Sauron", "Tolkien Lore"],
    segments: [
      {
        chapterLabel: "THE FORBIDDEN QUESTION",
        headline: "Even Worse Than Sauron Himself",
        subline: "TOLKIEN'S OWN ANSWER IN LETTER #246",
        sourceTag: "part1a",
        plateTag: "timeless_halls",
        narration:
          "Almost every Lord of the Rings fan assumes that if Gandalf had taken the One Ring from Frodo in Bag End, he would simply become another Dark Lord like Sauron — cruel, fiery, and tyrannical. But in September 1963, J.R.R. Tolkien wrote a chilling private letter known as Letter 246 answering this exact question. And Tolkien's answer is far more terrifying than anything Peter Jackson could put on screen: Gandalf with the One Ring would not merely have replaced Sauron. He would have become far worse.",
      },
      {
        chapterLabel: "PART I · EQUAL IN COSMIC STATURE",
        headline: "Could Gandalf Actually Master the One Ring?",
        subline: "OLÓRIN VS. MAIRON · TWO MAIAR OF VALINOR",
        sourceTag: "part1b",
        plateTag: "valinor",
        quoteText: "Of the others only Gandalf might be expected to master him — being an emissary of the Powers and a creature of the same order, an immortal spirit taking a visible physical form.",
        quoteSource: "J.R.R. Tolkien · Letter #246 (1963)",
        narration:
          "To understand why, remember what Gandalf actually is. Neither Aragorn, nor Elrond, nor even Galadriel could have wrested full ownership of the Ring away from Sauron in a direct duel of wills. Why? Because Sauron is not a mortal king — he is a Maia, an immortal angelic spirit older than the world. Gandalf, known in Valinor as Olórin, is a Maia of the exact same cosmic rank. In Letter 246, Tolkien explicitly states that Gandalf is the ONLY being in Middle-earth capable of claiming the Ring and truly breaking Sauron's ownership over it — destroying Sauron's physical spirit just as completely as throwing the Ring into Mount Doom.",
      },
      {
        chapterLabel: "PART II · THE TYRANNY OF GOODNESS",
        headline: "Why a Righteous Dark Lord Is Unstoppable",
        subline: "WHEN PITY BECOMES ABSOLUTE DOMINION",
        sourceTag: "part2b",
        plateTag: "iron_crown",
        quoteText: "Gandalf as Ring-Lord would have been far worse than Sauron. He would have remained 'righteous', but self-righteous. He would have continued to rule and order things for 'good'...",
        quoteSource: "J.R.R. Tolkien · Letter #246",
        narration:
          "Here is the nightmare Tolkien lays bare. Under Sauron, evil is obvious — chains, ash, whips, and shadow. People know Sauron is evil, so hope and rebellion never die in the human heart. Under Ring-Lord Gandalf, evil would wear the mask of mercy. Driven by Narya and his ancient compassion, Gandalf would enforce peace by force, erase poverty by stripping free will, and outlaw sorrow by banning choice itself. As Tolkien wrote, Gandalf would make good detestable — turning virtue itself into a prison where nobody could even remember why freedom mattered.",
      },
      {
        chapterLabel: "PART III · WHY HE CHOSE THE HOBBITS",
        headline: "The True Wisdom of Olórin",
        subline: "THE LESSON OF NIENNA · PITY & HUMILITY",
        sourceTag: "part3c",
        plateTag: "vingilot",
        ctaBadge: "DEBATE BELOW + ENTER 1K GIVEAWAY",
        narration:
          "That is why Gandalf recoils in Bag End with genuine terror when Frodo holds out the Ring: 'Do not tempt me! Through me it would wield a power too great and terrible to imagine.' Because Gandalf studied under Nienna, the Vala of pity and grief, he knew his own greatest virtue was the exact doorway the Ring would corrupt. Tell us in the comments: would you rather survive under Sauron's open iron empire, or under Gandalf's 'perfect, righteous' dictatorship? And visit chroniclesofarda.com to explore all 25 of Tolkien's Letters and enter our 1,000-Subscriber Merch Giveaway!",
      },
    ],
  },
  {
    id: "bp_tom_bombadil",
    category: "lotr_bridge",
    title: "Who Is Tom Bombadil Really? Every Clue Hidden in Tolkien's Letters",
    subtitle: "Unpacking Middle-earth's greatest unsolved enigma — why the One Ring has zero power over Eldest, and Tolkien's real explanation in Letters #144 & #153.",
    format: "16x9",
    suggestedDurationMin: 8,
    debateQuestion: "What is YOUR theory on Tom Bombadil: the Music of the Ainur incarnate, an unfallen Maia, or the spirit of Arda itself?",
    tags: ["Tom Bombadil", "Lord of the Rings", "Tolkien Letters", "One Ring", "The Silmarillion", "Tolkien Lore"],
    segments: [
      {
        chapterLabel: "THE UNTOUCHED ENIGMA",
        headline: "The Only Being the One Ring Cannot Touch",
        subline: "THE OLD FOREST · THIRD AGE 3018",
        sourceTag: "part1a",
        plateTag: "doriath",
        narration:
          "Gandalf is terrified to touch the One Ring. Galadriel trembles when it is offered to her. Even Sauron himself is bound to its fate. Yet in the middle of The Fellowship of the Ring, a singing woodland figure in bright yellow boots casually slips Sauron's masterpiece onto his finger, laughs out loud, doesn't turn invisible, makes the Ring itself vanish with a flick of his wrist, and hands it back to Frodo as if it were a shiny pebble. Who on earth is Tom Bombadil?",
      },
      {
        chapterLabel: "CLUE I · OLDER THAN MORGOTH",
        headline: "He Was Here Before the Dark Lord Came From Outside",
        subline: "THE COUNCIL OF ELROND · IARWAIN BEN-ADAR",
        sourceTag: "part1b",
        plateTag: "timeless_halls",
        narration:
          "Tom's own words drop a cosmological bombshell. 'Eldest, that's what I am,' he tells Frodo. 'Tom remembers the first raindrop and the first acorn. He knew the dark under the stars when it was fearless — before the Dark Lord came from Outside.' Notice that capitalization: the Dark Lord from Outside is not Sauron — it is Melkor, Morgoth himself, descending from the Timeless Halls into Arda at the dawn of creation! The Elves call Tom Iarwain Ben-adar — Oldest and Fatherless.",
      },
      {
        chapterLabel: "CLUE II · WHAT TOLKIEN ACTUALLY WROTE",
        headline: "Letters #144 & #153 Shatter the Popular Fan Theories",
        subline: "NOT ERU ILÚVATAR · AN INTENTIONAL ENIGMA",
        sourceTag: "part2a",
        plateTag: "valinor",
        quoteText: "Even in a mythical Age there must be some enigmas, as there always are. Tom Bombadil is one — intentionally.",
        quoteSource: "J.R.R. Tolkien · Letter #144 (1954)",
        narration:
          "First, Tolkien explicitly shot down the most famous fan theory: in Letter 153 he confirmed that Tom Bombadil is NOT Eru Ilúvatar, God Himself. Instead, Tolkien explained in Letter 144 and Letter 153 that Tom represents a pure, uncorrupted delight in knowing and naming living things without any desire to dominate, possess, or control them. Because the One Ring operates entirely through the will to dominate, Tom has zero handle for the Ring to grab. He is completely immune to its temptation — yet for that very reason, Gandalf warns at the Council of Elrond that Tom would simply forget the Ring and lose it, and if Sauron conquered all the world, Tom would fall last as he was first.",
      },
      {
        chapterLabel: "THE VERDICT",
        headline: "The Living Echo of the Unmarred Music",
        subline: "EXPLORE MORE AT CHRONICLESOFARDA.COM",
        sourceTag: "part3b",
        plateTag: "valinor",
        ctaBadge: "SHARE YOUR THEORY + FREE ART BOOK",
        narration:
          "Whether you read Tom Bombadil as the living embodiment of the Ainulindalë's first theme, an independent spirit of the unmarred earth, or Tolkien's deliberate reminder that no system of lore can ever explain every wonder in creation, Tom proves the core philosophy of Middle-earth: true mastery is never about owning the world. Drop your favorite Bombadil theory in the comments, subscribe for Part IV of The Silmarillion Illustrated, and test your Tolkien knowledge with Daily Arda-dle at chroniclesofarda.com!",
      },
    ],
  },
  {
    id: "bp_new_shadow",
    category: "lotr_bridge",
    title: "The Dark Sequel to Lord of the Rings Tolkien Was Too Afraid to Finish (The New Shadow)",
    subtitle: "Inside Tolkien's abandoned Fourth Age thriller set 105 years after Aragorn's death — Gondor youth cults, Dark Tree conspiracies & why Tolkien walked away.",
    format: "16x9",
    suggestedDurationMin: 9,
    debateQuestion: "Are you glad Tolkien abandoned The New Shadow, or do you wish he had finished the dark Fourth Age sequel?",
    tags: ["The New Shadow", "Lord of the Rings Sequel", "Fourth Age", "Tolkien Lore", "Gondor", "Aragorn"],
    segments: [
      {
        chapterLabel: "THE ABANDONED SEQUEL",
        headline: "105 Years After the Fall of Sauron",
        subline: "FOURTH AGE GONDOR · KING ELDARION'S REIGN",
        sourceTag: "part3c",
        plateTag: "numenor",
        narration:
          "Most fans believe J.R.R. Tolkien ended Middle-earth cleanly when Frodo sailed away from the Grey Havens. Almost nobody realizes that Tolkien actually began writing a direct sequel to The Lord of the Rings called The New Shadow — set roughly 105 years after the downfall of Sauron, during the reign of Aragorn and Arwen's son, King Eldarion. Yet after just thirteen chilling pages, Tolkien put down his pen and abandoned it forever. What he wrote inside those thirteen pages reveals the darkest truth about human nature in his entire universe.",
      },
      {
        chapterLabel: "ACT I · BOREDOM IN PARADISE",
        headline: "When Peace Turns Rotten in Minas Tirith",
        subline: "BORLAS OF PEN-ARDUIIN & YOUNG SAELON",
        sourceTag: "part3b",
        plateTag: "gondolin",
        narration:
          "The story opens in a peaceful garden in Gondor, where an elderly nobleman named Borlas — the younger son of Beregond, Pippin's old friend from The Return of the King — debates with a sharp, cynical youth named Saelon. In a golden age without Orcs, without Nazgûl, and without Sauron, young men in Gondor have grown restless and bored with goodness. Boys play games pretending to be Orcs, vandalize orchards for sport, and whisper darkly about an underground cult called the Dark Tree — led by a mysterious figure named Herumor, meaning 'Black Lord' in Quenya.",
      },
      {
        chapterLabel: "ACT II · WHY TOLKIEN STOPPED",
        headline: "Letter #256 — Sinister and Depressing",
        subline: "THE DARKNESS WAS NO LONGER SAURON — IT WAS US",
        sourceTag: "part3a",
        plateTag: "angband",
        quoteText: "I did begin a story placed about 100 years after the Downfall, but it proved both sinister and depressing. Since we are dealing with Men it is inevitable that we should be concerned with the most regrettable feature of their nature: their quick satiety with good.",
        quoteSource: "J.R.R. Tolkien · Letter #256 (1964)",
        narration:
          "In Letter 256, Tolkien confessed why he could not bear to finish The New Shadow. With the Elves gone into the West and Sauron's external shadow broken, any new evil in the Fourth Age could no longer come from a fallen angel in Mordor. It could only come from the quiet rot inside human hearts — conspiracy, cynicism, and a 'quick satiety with good.' Instead of high mythic heroism, the story was turning into a grim political thriller. As Tolkien wrote, 'It would have been a thriller — and not worth doing.'",
      },
      {
        chapterLabel: "EPILOGUE · THE REAL ENDING OF ARDA",
        headline: "Read All 26 Books & 25 Letters at Chronicles of Arda",
        subline: "CHRONICLESOFARDA.COM/CANON",
        sourceTag: "part1a",
        plateTag: "vingilot",
        ctaBadge: "SUBSCRIBE + ENTER 1K MERCH GIVEAWAY",
        narration:
          "Today, the surviving draft of The New Shadow is published inside Volume 12 of The History of Middle-earth, The Peoples of Middle-earth — a haunting reminder that even after the Ring is unmade, every generation still faces its own shadow. Tell us in the comments: are you glad Tolkien left the Fourth Age in peace, or would you have read The New Shadow? Subscribe now for Part IV of The Silmarillion Illustrated and grab our free 17-page Art Book at chroniclesofarda.com!",
      },
    ],
  },
  {
    id: "bp_nirnaeth_tactical_battle",
    category: "documentary",
    title: "The Battle of Unnumbered Tears: Tactical Breakdown of Tolkien's Deadliest War (Nirnaeth Arnoediad)",
    subtitle: "Kings & Generals-style tactical map breakdown of Maedhros's grand anvil-and-hammer plan, Glaurung's dragons, Uldor's betrayal, and Húrin's legendary last stand.",
    format: "16x9",
    suggestedDurationMin: 16,
    debateQuestion: "If Uldor had never betrayed the East, could the Union of Maedhros have actually breached Angband?",
    tags: ["Nirnaeth Arnoediad", "Battle of Unnumbered Tears", "The Silmarillion", "Tolkien Battles", "Fingon", "Hurin", "Morgoth"],
    segments: [
      {
        chapterLabel: "TACTICAL BRIEFING · FIRST AGE 472",
        headline: "The Anvil of Fingon & The Hammer of Maedhros",
        subline: "THE GRAND UNION OF BELERIAND VS. ANGBAND",
        sourceTag: "part3c",
        plateTag: "angband",
        narration:
          "Every Battle in The Lord of the Rings — Helm's Deep, the Pelennor Fields, even the Black Gate — was a mere skirmish compared to the Fifth Battle of Beleriand: Nirnaeth Arnoediad, the Battle of Unnumbered Tears. In First Age 472, Maedhros conceived the boldest military pincer in Tolkien's entire mythology: two massive allied hosts of Elves, Dwarves, and Men marching simultaneously from West and East to crush Morgoth's armies between Fingon's anvil and Maedhros's hammer.",
      },
      {
        chapterLabel: "PHASE I · MORGOTH'S CRUEL PROVOCATION",
        headline: "The Murder of Gelmir & Gwindor's Fatal Charge",
        subline: "THE WESTERN PLAIN OF ANFAUGLITH",
        sourceTag: "part3c",
        plateTag: "helcaraxe",
        narration:
          "Morgoth knew he could not afford to fight both armies at once. So his captains dragged Gelmir, a blinded Elven captive from Nargothrond, directly in front of the Western lines and executed him in view of his own brother Gwindor. Blinded by grief, Gwindor sounded his horn too early. His cavalry charged straight across the ash-plain, punching all the way to the very doors of Angband — forcing High King Fingon to commit his entire western army before Maedhros had even reached the battlefield.",
      },
      {
        chapterLabel: "PHASE II · THE TIDE TURNS — AND BETRAYAL STRIKES",
        headline: "Gondolin Arrives, Then Uldor Breaks the East",
        subline: "UTÚLIE'N AURË! · THE DAY HAS COME!",
        sourceTag: "part3b",
        plateTag: "gondolin",
        quoteText: "Utúlie'n aurë! Aiya Eldalië ar Atanatári, utúlie'n aurë! The day has come!",
        quoteSource: "High King Fingon · The Silmarillion",
        narration:
          "For one breathtaking hour, victory looked within reach. Out of the hidden southern passes marched ten thousand gleaming blades of Gondolin under King Turgon, cutting straight through Morgoth's flank to reunite with Fingon. Then Morgoth unleashed his reserve: Glaurung the Father of Dragons, Gothmog Lord of Balrogs, and the poisoned dagger of treachery. In the East, Uldor the Accursed turned his Easterling host straight into the back of Maedhros's army — shattering the Union forever.",
      },
      {
        chapterLabel: "PHASE III · AURË ENTULUVA!",
        headline: "Húrin's Last Stand — Seventy Trolls in the Fen of Serech",
        subline: "DAY SHALL COME AGAIN!",
        sourceTag: "part3c",
        plateTag: "doriath",
        ctaBadge: "LEARN ELVISH BATTLE CRIES AT CHRONICLESOFARDA.COM",
        narration:
          "To buy Turgon time to retreat safely back to Gondolin, Húrin and his brother Huor planted the Men of Dor-lómin across the Fens of Serech. Every single warrior stood until nightfall. Last of all stood Húrin alone, wielding a two-handed battle-axe; seventy times he hewed down the troll-guard of Gothmog, shouting with every stroke: 'Aurë entuluva! Day shall come again!' Only when he was buried beneath a mountain of slain foes was he taken alive to face Morgoth. Tell us below: could Maedhros have won without Uldor's treachery? Subscribe and explore our interactive Beleriand battle map at chroniclesofarda.com!",
      },
    ],
  },
  {
    id: "bp_power_hierarchy_scale",
    category: "lotr_bridge",
    title: "Tolkien's Cosmic Power Hierarchy Explained: From Hobbits to Eru Ilúvatar (Complete Scale)",
    subtitle: "Visual power ladder climbing from Shire Hobbits and Númenórean Kings through Nazgûl, Balrogs, Gandalf, Sauron, Valar, Ungoliant, and Eru Ilúvatar.",
    format: "16x9",
    suggestedDurationMin: 14,
    debateQuestion: "Who is the single most underrated powerhouse in Tolkien's Legendarium — Fingolfin, Melian, Luthien, or Ungoliant?",
    tags: ["Tolkien Power Scale", "Strongest Characters LOTR", "Morgoth vs Sauron", "Eru Iluvatar", "Lord of the Rings", "The Silmarillion"],
    segments: [
      {
        chapterLabel: "TIER 1–2 · MORTAL COURAGE & HIGH ELVES",
        headline: "Hobbits, Númenóreans & The Light of Valinor",
        subline: "FROM BAG END TO GLORFINDEL & GALADRIEL",
        sourceTag: "part2a",
        plateTag: "tirion",
        narration:
          "In J.R.R. Tolkien's universe, power is never just raw muscle — it is spiritual authority, ancient light, and the willpower to shape reality itself. At the base of the ladder stand Hobbits and mortal Men, whose hidden superpower is resilience against corruption. Above them rise the Númenóreans like Aragorn, and higher still the High Elves who actually beheld the Two Trees of Valinor — warriors like Glorfindel, Galadriel, and High King Fingolfin, who rode to the gates of Angband and wounded a literal god seven times in single combat.",
      },
      {
        chapterLabel: "TIER 3 · THE MAIAR (ANGELS IN FLESH)",
        headline: "Balrogs, Gandalf, Melian & Sauron at Full Might",
        subline: "IMMORTAL SPIRITS OLDER THAN THE WORLD",
        sourceTag: "part1a",
        plateTag: "timeless_halls",
        narration:
          "Above every Elf and Man stand the Maiar — immortal angelic beings who helped sing the cosmos into existence before the world began. Durin's Bane, the Balrog of Moria, is a fallen Maia of fire. Gandalf the White is a Maia sent in mortal robes to restrain his full radiance. Melian wove an impenetrable magical barrier around an entire kingdom. And at the peak of the Maiar stands Sauron — greatest lieutenant of Morgoth, who poured his native angelic power into the One Ring to dominate every will in Middle-earth.",
      },
      {
        chapterLabel: "TIER 4–5 · THE VALAR, MORGOTH & UNGOLIANT",
        headline: "The Powers That Shaped Continents — And The Void Spider",
        subline: "MANWË · ULMO · TULKAS · MELKOR · UNGOLIANT",
        sourceTag: "part2b",
        plateTag: "valinor",
        narration:
          "Yet Sauron himself was only a servant compared to the fourteen Valar — archangels who raised mountain ranges, lit the Sun and Moon, and forged the oceans. Greatest of all created beings was originally Melkor, later named Morgoth: so vast that in the First Age he poured his very essence into the physical matter of the entire planet, making all of Middle-earth 'Morgoth's Ring.' Only once did Morgoth scream in terror — when Ungoliant, the primordial spider of the Outer Void, drank the Two Trees dry and nearly devoured the Dark Lord alive.",
      },
      {
        chapterLabel: "TIER 6 · THE ONE ABOVE ALL",
        headline: "Eru Ilúvatar & The Flame Imperishable",
        subline: "OUTSIDE TIME · THE AUTHOR OF THE MUSIC",
        sourceTag: "part1a",
        plateTag: "vingilot",
        ctaBadge: "VOTE YOUR #1 POWERHOUSE + FREE ART BOOK",
        narration:
          "And at the summit — infinitely beyond Morgoth, beyond Ungoliant, and beyond time itself — stands Eru Ilúvatar, the One. Eru alone holds the Flame Imperishable, the true power of creation; with a single thought He reshaped the flat world into a sphere, drowned Númenor beneath the sea, and sent Gandalf back across death itself. Who do you think is the most underrated powerhouse in Tolkien's universe? Drop your pick below, subscribe for Part IV of The Silmarillion Illustrated, and test your lore mastery at chroniclesofarda.com!",
      },
    ],
  },
];
