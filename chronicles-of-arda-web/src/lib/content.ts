export const SITE = {
  name: "Chronicles of Arda",
  tagline: "Tolkien's Complete Universe — Illustrated Cinema, All 26 Books, Letters, Interactive Atlas & Mini-Games",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://chroniclesofarda.com",
  youtubeChannel: "https://www.youtube.com/@ChroniclesOfArdaTV",
  youtubeSubscribe: "https://www.youtube.com/@ChroniclesOfArdaTV?sub_confirmation=1",
  shopifyStore: process.env.NEXT_PUBLIC_SHOP_URL || "https://shop.chroniclesofarda.com",
  playlistUrl: "https://www.youtube.com/playlist?list=PLZKDzNUQJEVY",
};

export interface Episode {
  id: string;
  part: string;
  title: string;
  subtitle: string;
  duration: string;
  youtubeId: string;
  thumb: string;
  languages: number;
  summary: string;
}

export const EPISODES: Episode[] = [
  {
    id: "part-1a",
    part: "PART 1A",
    title: "Ainulindalë & Valaquenta",
    subtitle: "The Music of the Ainur & The Lords of the Valar",
    duration: "46:38",
    youtubeId: "tN6g2emuL1U",
    thumb: "/images/plates/timeless_halls.jpg",
    languages: 15,
    summary:
      "Before Sauron or the One Ring, Eru Ilúvatar sang the universe into existence — until Melkor wove the First Discord into the Great Music.",
  },
  {
    id: "part-1b",
    part: "PART 1B",
    title: "Of the Beginning of Days",
    subtitle: "The Two Lamps, The Two Trees of Valinor & The Dwarves",
    duration: "37:38",
    youtubeId: "H4-16R375VQ",
    thumb: "/images/plates/valinor.jpg",
    languages: 15,
    summary:
      "From the fall of Illuin and Ormal to the singing of Telperion and Laurelin, Aulë's secret creation of the Dwarves, and Yavanna's Ents.",
  },
  {
    id: "part-2a",
    part: "PART 2A",
    title: "The Awakening of the Elves",
    subtitle: "Cuiviénen, The Chaining of Melkor, Thingol & Eldamar",
    duration: "47:38",
    youtubeId: "-5O4ggfSyQU",
    thumb: "/images/plates/tirion.jpg",
    languages: 15,
    summary:
      "The Firstborn open their eyes beneath the stars of Cuiviénen, the Valar besiege Utumno, and the Eldar cross the Great Sea to Tirion.",
  },
  {
    id: "part-2b",
    part: "PART 2B",
    title: "Fëanor, The Silmarils & The Darkening",
    subtitle: "The Three Jewels, Ungoliant & The Death of the Two Trees",
    duration: "42:54",
    youtubeId: "NFRji8Hzvq4",
    thumb: "/images/plates/silmarils.jpg",
    languages: 15,
    summary:
      "Melkor walks free in Valinor, Fëanor forges the three imperishable Silmarils, and Ungoliant devours the light of the world.",
  },
  {
    id: "part-3a",
    part: "PART 3A",
    title: "The Flight of the Noldor",
    subtitle: "The Oath of Fëanor, Alqualondë & Crossing the Helcaraxë",
    duration: "42:18",
    youtubeId: "J90DeyDUs5Q",
    thumb: "/images/plates/helcaraxe.jpg",
    languages: 15,
    summary:
      "Fëanor swears his unbreakable Oath, blood stains the swan-ships of Alqualondë, Mandos pronounces his Doom, and Fingolfin braves the Grinding Ice.",
  },
  {
    id: "part-3b",
    part: "PART 3B",
    title: "The Sindar, Sun, Moon & Awakening of Men",
    subtitle: "Doriath, The Last Fruit of Laurelin & The First Sunrise",
    duration: "44:02",
    youtubeId: "QU69sfNdflQ",
    thumb: "/images/plates/doriath.jpg",
    languages: 15,
    summary:
      "King Thingol and Melian guard Doriath while Yavanna raises the Sun and Moon from the dying Trees — awakening mortal Men in the East.",
  },
  {
    id: "part-3c",
    part: "PART 3C",
    title: "The Return of the Noldor to Beleriand",
    subtitle: "Fëanor's Fall, Maedhros on Thangorodrim & The Siege of Angband",
    duration: "37:44",
    youtubeId: "ofrKNpKxs6M",
    thumb: "/images/plates/angband.jpg",
    languages: 15,
    summary:
      "Balrogs ambush Fëanor before Angband's gates, Fingon rescues Maedhros from Thangorodrim, and the Exiles forge the Great Kingdoms of Beleriand.",
  },
  {
    id: "part-4a",
    part: "PART 4A",
    title: "The Realms of Beleriand & Hidden City of Gondolin",
    subtitle: "Nargothrond, Turgon's Secret City & The Noldor in Beleriand",
    duration: "39:26",
    youtubeId: "jPDPye9BqSo",
    thumb: "/images/part4a.jpg",
    languages: 15,
    summary:
      "Ulmo guides Finrod to carve Nargothrond and Turgon to raise the hidden white city of Gondolin behind the Encircling Mountains.",
  },
  {
    id: "part-4b",
    part: "PART 4B",
    title: "The Curse of Maeglin & The Coming of Men",
    subtitle: "Dark Elf Eöl, Aredhel's Flight & The Three Houses of the Edain",
    duration: "57:32",
    youtubeId: "r8ZqjwglGn4",
    thumb: "/images/part4b.jpg",
    languages: 15,
    summary:
      "Aredhel wanders into the shadowed woods of Nan Elmoth to meet Eöl the Dark Elf, while Bëor, Haleth, and Hador lead mortal Men into Beleriand.",
  },
  {
    id: "part-4c",
    part: "PART 4C",
    title: "Fingolfin vs. Morgoth: Fall of the High King",
    subtitle: "Dagor Bragollach, Seven Wounds & The Hammer Grond",
    duration: "36:43",
    youtubeId: "ltoD0B0b1UU",
    thumb: "/images/part4c.jpg",
    languages: 15,
    summary:
      "Morgoth breaks the Siege of Angband in rivers of flame, and High King Fingolfin rides alone to the iron gates to challenge the Dark Lord in single combat.",
  },
  {
    id: "part-5a",
    part: "PART 5A",
    title: "Beren & Lúthien: The Enchanted Forest & Quest of the Silmaril",
    subtitle: "Doriath, Thingol's Bride-Price & The Ring of Barahir",
    duration: "27:10",
    youtubeId: "lWfAHZZ_LIY",
    thumb: "/images/part5a.jpg",
    languages: 15,
    summary:
      "Mortal outlaw Beren crosses the Girdle of Melian to find Lúthien dancing beneath the stars — and King Thingol demands a Silmaril from Morgoth's Iron Crown.",
  },
  {
    id: "part-5b",
    part: "PART 5B",
    title: "Sauron vs. Finrod & Lúthien Before Morgoth's Throne",
    subtitle: "Tol-in-Gaurhoth, Huan the Hound & The Silmaril Won",
    duration: "23:25",
    youtubeId: "_h6BHNOO7lk",
    thumb: "/images/part5b.jpg",
    languages: 15,
    summary:
      "Finrod Felagund duels Sauron in songs of power, Huan breaks the Wolf-Lord's hold, and Lúthien sings Morgoth and his entire Angband court into enchanted sleep.",
  },
  {
    id: "part-5c",
    part: "PART 5C",
    title: "Nírnaeth Arnoediad: The Battle of Unnumbered Tears",
    subtitle: "Union of Maedhros, Easterling Betrayal & Húrin's Last Stand",
    duration: "24:39",
    youtubeId: "3y6PQiePLx4",
    thumb: "/images/part5c.jpg",
    languages: 15,
    summary:
      "Elves, Men, and Dwarves unite to assault Angband, until treachery shatters the host — and Húrin stands alone crying 'Aurë entuluva!' seventy times.",
  },
  {
    id: "part-6a",
    part: "PART 6A",
    title: "Túrin in Doriath, Amon Rûdh & Beleg Strongbow",
    subtitle: "Dor-lómin, The Dragon-Helm of Hador & Mîm's Betrayal",
    duration: "23:21",
    youtubeId: "1_2ViEDWM0g",
    thumb: "/images/part6a.jpg",
    languages: 15,
    summary:
      "Húrin's cursed son Túrin rises beside King Thingol and Beleg Strongbow in Doriath before exile drives him into the outlaw wilds of Amon Rûdh.",
  },
  {
    id: "part-6b",
    part: "PART 6B",
    title: "The Black Sword of Nargothrond & Fall to Glaurung",
    subtitle: "Anglachel, Mormegil & The Bridge of the Narog",
    duration: "20:12",
    youtubeId: "nU2_45hulUs",
    thumb: "/images/part6b.jpg",
    languages: 15,
    summary:
      "After Beleg's tragic death in Taur-nu-Fuin, Túrin becomes Mormegil the Black Sword — until pride builds a bridge that invites Glaurung's fire.",
  },
  {
    id: "part-6c",
    part: "PART 6C",
    title: "Nienor Níniel, Slaying of Glaurung & Fate of Gurthang",
    subtitle: "Cabed-en-Aras, The Dragon's Dying Words & The Black Blade",
    duration: "18:21",
    youtubeId: "ExSCfwOYBLE",
    thumb: "/images/part6c.jpg",
    languages: 15,
    summary:
      "Under Glaurung's spell, sorrow swallows Brethil until Turambar leaps beneath Cabed-en-Aras to drive Gurthang home and hears the Dragon's final truth.",
  },
  {
    id: "part-7a",
    part: "PART 7A",
    title: "The Ruin of Doriath, Húrin & The Nauglamír",
    subtitle: "Húrin's Release, The Dwarven Necklace & Fall of Menegroth",
    duration: "21:30",
    youtubeId: "5pPhSyvTeYY",
    thumb: "/images/part7a.jpg",
    languages: 15,
    summary:
      "Freed by Morgoth to sow despair, Húrin bears the Nauglamír from ruined Nargothrond to King Thingol — igniting the bitter quarrel that breaks the Girdle of Melian.",
  },
  {
    id: "part-7b",
    part: "PART 7B",
    title: "Tuor & The Fall of Gondolin",
    subtitle: "Ulmo's Sea-Call, Maeglin's Betrayal, Dragons & Glorfindel's Stand",
    duration: "15:31",
    youtubeId: "VxDIOz57sAE",
    thumb: "/images/part7b.jpg",
    languages: 15,
    summary:
      "Guided by the Sea-Lord Ulmo, mortal Tuor reaches the Hidden City before Morgoth's Balrogs and fire-drakes breach Gondolin and Glorfindel holds the mountain pass.",
  },
  {
    id: "part-7c",
    part: "PART 7C",
    title: "Voyage of Eärendil & The War of Wrath",
    subtitle: "Vingilot, Ancalagon the Black & The Casting Out of Morgoth",
    duration: "19:36",
    youtubeId: "nS-84aOe_hw",
    thumb: "/images/part7c.jpg",
    languages: 15,
    summary:
      "Bearing a Silmaril upon his brow, Eärendil sails Vingilot to Valinor to plead for Arda — summoning the Host of the Valar to shatter Ancalagon and cast Morgoth into the Void.",
  },
  {
    id: "part-8a",
    part: "PART 8A",
    title: "The Rise of Númenor & The Ban of the Valar",
    subtitle: "Elros Tar-Minyatur, The Isle of Gift & The Shadow of Mortality",
    duration: "19:17",
    youtubeId: "Hq5p2eiWDQw",
    thumb: "/images/part8a.jpg",
    languages: 15,
    summary:
      "Raised from the sea as a reward for the Edain, the Star-shaped Isle of Númenor blooms into Middle-earth's mightiest mortal realm — until envy of immortality clouds its kings.",
  },
  {
    id: "part-8b",
    part: "PART 8B",
    title: "Ar-Pharazôn, Captive Sauron & The Temple of Morgoth",
    subtitle: "Umbar's Surrender, The Burning of Nimloth & Isildur's Theft",
    duration: "16:15",
    youtubeId: "Fhqf62XbNmc",
    thumb: "/images/part8b.jpg",
    languages: 15,
    summary:
      "King Ar-Pharazôn humbles Sauron in chains only to be poisoned by his counsel, raising a black temple of fire while young Isildur steals a single fruit of the White Tree.",
  },
  {
    id: "part-8c",
    part: "PART 8C",
    title: "The Great Armament & The Drowning of Númenor",
    subtitle: "Akallabêth, The Bending of the World & Elendil's Nine Ships",
    duration: "15:20",
    youtubeId: "g7VuuKZdVEY",
    thumb: "/images/part8c.jpg",
    languages: 15,
    summary:
      "When Ar-Pharazôn's golden fleet sets foot upon Aman, Eru Ilúvatar bends the world into a sphere — swallowing Númenor beneath the abyss while Elendil's nine ships ride the storm to Middle-earth.",
  },
];

export const FEATURED_SPECIALS = [
  {
    tag: "DEEP LORE · 22 MIN",
    title: "Morgoth: Sauron's True Master Explained",
    subtitle: "How the First Dark Lord broke the Lamps, Trees, and Arda itself",
    youtubeId: "L0cgsva3dyw",
    thumb: "/images/explainer_morgoth.jpg",
  },
  {
    tag: "DEEP LORE · 22 MIN",
    title: "7 Ancient Beings Older & Stronger Than Sauron",
    subtitle: "From Ungoliant, Tom Bombadil & Gothmog to Tulkas and Morgoth",
    youtubeId: "WDzWglZf7aI",
    thumb: "/images/explainer_7_beings.jpg",
  },
  {
    tag: "DEEP LORE · 22 MIN",
    title: "The Untold 8,000-Year Life of Galadriel",
    subtitle: "Older than the Sun & Moon — Valinor, Fëanor's Rivalry & Lothlórien",
    youtubeId: "z0isUVqBGqI",
    thumb: "/images/explainer_galadriel.jpg",
  },
  {
    tag: "GREAT TALES · 12 MIN",
    title: "The Children of Húrin in 12 Minutes (Illustrated Summary)",
    subtitle: "Túrin Turambar, Glaurung the Dragon & The Curse of Morgoth",
    youtubeId: "F6YDMHlzUsk",
    thumb: "/images/children_of_hurin_12m.jpg",
  },
  {
    tag: "MYSTERY · DEEP LORE",
    title: "Who Is Tom Bombadil Really? Every Clue in Tolkien's Letters",
    subtitle: "Eldest & Fatherless — Why the One Ring Had No Power Over Him",
    youtubeId: "Jk752IYkGPs",
    thumb: "/images/plates/doriath.jpg",
  },
  {
    tag: "LOTR BRIDGE",
    title: "Where Did Gandalf Actually Come From?",
    subtitle: "Olórin of Valinor & The Angelic Order of the Istari",
    youtubeId: "miHy96FETiU",
    thumb: "/images/plates/valinor.jpg",
  },
  {
    tag: "LORE ESSAY",
    title: "Before Sauron: Meet His Terrifying Master Morgoth",
    subtitle: "How Melkor shattered the Lamps, Trees, and Arda itself",
    youtubeId: "yaSCRJJ5kic",
    thumb: "/images/plates/iron_crown.jpg",
  },
  {
    tag: "VERSUS DEBATE",
    title: "Fëanor vs. Fingolfin — Who Was Truly Right?",
    subtitle: "Genius vs. Steadfast Honor across the Grinding Ice",
    youtubeId: "KUWRHGP4NUo",
    thumb: "/images/plates/ringil.jpg",
  },
  {
    tag: "TOP 5 LORE",
    title: "5 Beings Older & Stronger Than Sauron",
    subtitle: "From Ungoliant and Gothmog to Tom Bombadil & Morgoth",
    youtubeId: "pK2nTgXEpBA",
    thumb: "/images/plates/vingilot.jpg",
  },
];

export interface LoreFaq {
  q: string;
  a: string;
}

export interface LoreArticle {
  slug: string;
  title: string;
  seoTitle: string;
  description: string;
  category: string;
  readTime: string;
  youtubeId: string;
  image: string;
  sections: Array<{ heading: string; body: string }>;
  faqs?: LoreFaq[];
}

export const LORE_ARTICLES: LoreArticle[] = [
  {
    slug: "before-sauron-melkor-morgoth",
    title: "Before Sauron: How Melkor (Morgoth) Broke the World",
    seoTitle: "Before Sauron: Melkor (Morgoth) Explained | Chronicles of Arda",
    description:
      "Sauron was only a lieutenant. Discover the complete illustrated history of Melkor (Morgoth), the First Dark Lord of Tolkien's legendarium.",
    category: "Dark Lords",
    readTime: "6 min read",
    youtubeId: "L0cgsva3dyw",
    image: "/images/explainer_morgoth.jpg",
    sections: [
      {
        heading: "The Mightiest of the Ainur",
        body: "Long before the forging of the One Ring, Melkor was given greater gifts of power and knowledge than any other spirit created by Eru Ilúvatar. Yet his hunger to command the Flame Imperishable drove him into the Void in search of a power that belonged to the Creator alone.",
      },
      {
        heading: "The Three Themes & The First Rebellion",
        body: "When Ilúvatar revealed the Great Music, Melkor wove loud, repetitive discord into the harmony. Twice Ilúvatar raised a new theme to answer him — and in the Third Theme, quiet and sorrowful, the Children of Ilúvatar were conceived, turning even Melkor's rebellion into deeper beauty.",
      },
      {
        heading: "From Melkor to Morgoth — And Why Arda Was 'Morgoth's Ring'",
        body: "After toppling the Two Lamps and later devouring the Two Trees of Valinor with Ungoliant, Melkor stole the three Silmarils and fled to Angband. In History of Middle-earth Vol. 10 (Morgoth's Ring), Tolkien explains that just as Sauron poured his essence into the One Ring, Morgoth dispersed his colossal power into the very physical matter of Arda itself.",
      },
    ],
    faqs: [
      { q: "Was Morgoth stronger than Sauron?", a: "Immeasurably so. Morgoth was the mightiest of the Valar (archangels), whereas Sauron was a lesser Maia spirit who served as Morgoth's chief lieutenant." },
      { q: "What happened to Morgoth at the end of the First Age?", a: "After the War of Wrath, the Valar hewed Morgoth's feet from beneath him, bound him with the chain Angainor, and thrust him through the Door of Night into the Timeless Void." },
    ],
  },
  {
    slug: "feanor-and-the-silmarils",
    title: "Why the Silmarils Were Greater Than the One Ring",
    seoTitle: "Fëanor & The Silmarils Explained | Chronicles of Arda",
    description:
      "How Fëanor captured the light of the Two Trees inside three living jewels — and why their theft sparked a 500-year war.",
    category: "Relics & Craft",
    readTime: "7 min read",
    youtubeId: "NFRji8Hzvq4",
    image: "/images/plates/silmarils.jpg",
    sections: [
      {
        heading: "Light Captured Before the Sun and Moon",
        body: "Crafted from silima crystal at the height of Valinor's bliss, the three Silmarils held the blended radiance of Telperion and Laurelin. Even Varda hallowed them so that no mortal flesh or evil hand could touch them without being burned.",
      },
      {
        heading: "The Oath That Doomed the Noldor",
        body: "When Morgoth murdered High King Finwë at Formenos and fled with the jewels, Fëanor and his seven sons swore an unbreakable Oath calling upon Ilúvatar himself — binding them to pursue anyone, friend or foe, who withheld a Silmaril.",
      },
      {
        heading: "The Final Resting Places of All Three Jewels",
        body: "Prophecy dictated that the fate of Arda was bound up with the Silmarils: one sails eternally through the heavens upon Eärendil's brow as the Morning Star, one sank into the fiery chasms of the Earth with Maedhros, and one rests forever in the depths of the Great Sea cast by Maglor.",
      },
    ],
    faqs: [
      { q: "How many Silmarils were created?", a: "Exactly three — forged by Fëanor out of silima crystal infused with the blended light of Telperion and Laurelin." },
      { q: "Could Fëanor ever make more Silmarils?", a: "No. Even Fëanor himself declared that some works can only be accomplished once, and his heart would break if they were destroyed." },
    ],
  },
  {
    slug: "two-trees-of-valinor",
    title: "The Two Trees of Valinor: Telperion & Laurelin",
    seoTitle: "The Two Trees of Valinor Explained | Chronicles of Arda",
    description:
      "Before the Sun and Moon existed, silver Telperion and golden Laurelin illuminated the Undying Lands. Explore their creation and tragic fall.",
    category: "Elder Days",
    readTime: "5 min read",
    youtubeId: "H4-16R375VQ",
    image: "/images/plates/valinor.jpg",
    sections: [
      {
        heading: "Yavanna's Greatest Song",
        body: "Upon the green mound of Ezellohar outside the golden gates of Valmar, Yavanna sang while Nienna watered the earth with tears. From the soil rose two slender saplings that grew into the greatest lights Arda ever knew: silver Telperion and golden Laurelin.",
      },
      {
        heading: "The Mingling of the Lights",
        body: "Each Tree waxed and waned over a twelve-hour cycle, and twice each day their silver and gold light mingled in shimmering twilight — the very light Fëanor preserved inside the Silmarils before Ungoliant poisoned their roots.",
      },
      {
        heading: "Legacy in Gondor & the Sky",
        body: "Even after their death, Telperion's last silver flower became the Moon and Laurelin's last golden fruit became the Sun. A silver-leafed seedling modeled after Telperion — Galathilion — passed down through Númenor to become the White Tree of Gondor!",
      },
    ],
    faqs: [
      { q: "Is the White Tree of Gondor related to the Two Trees?", a: "Yes! It descends via Nimloth of Númenor and Celeborn of Tol Eressëa from Galathilion, a tree Yavanna made in Tirion in the image of silver Telperion." },
    ],
  },
  {
    slug: "ainulindale-music-of-the-ainur",
    title: "Ainulindalë Explained: How Tolkien's God Sang the Universe",
    seoTitle: "Ainulindalë Summary & Lore Guide | Chronicles of Arda",
    description:
      "A clear, illustrated guide to the opening chapter of The Silmarillion — Eru Ilúvatar, the Ainur, the Flame Imperishable, and the creation of Eä.",
    category: "Creation Myth",
    readTime: "6 min read",
    youtubeId: "tN6g2emuL1U",
    image: "/images/plates/timeless_halls.jpg",
    sections: [
      {
        heading: "The Timeless Halls",
        body: "In the beginning there was Eru, the One, who in Arda is called Ilúvatar. From his thought came the Ainur — angelic spirits who sang before him, first alone and then together in a symphony that gave shape to reality itself.",
      },
      {
        heading: "Eä — Let These Things Be!",
        body: "Showing the Ainur a vision of the World woven from their song, Ilúvatar spoke a single word — Eä! — sending the Flame Imperishable into the heart of the Void so that the World truly existed, inviting the Valar and Maiar to descend and shape it.",
      },
    ],
    faqs: [
      { q: "What does 'Ainulindalë' mean in Quenya?", a: "It means 'The Music of the Ainur' — the creation symphony sung before time began." },
    ],
  },
  {
    slug: "first-age-timeline",
    title: "Complete First Age Timeline & Illustrated Watch Order",
    seoTitle: "The Silmarillion First Age Timeline & Watch Guide | Chronicles of Arda",
    description:
      "Follow every major turning point of the Elder Days from the Music of the Ainur to the War of Wrath in exact chronological watch order.",
    category: "Timeline",
    readTime: "6 min read",
    youtubeId: "-5O4ggfSyQU",
    image: "/images/plates/tirion.jpg",
    sections: [
      {
        heading: "Years of the Lamps & Years of the Trees (Parts 1A–2B)",
        body: "Covered in Parts 1A, 1B, 2A, and 2B: the Music of Creation, the Two Lamps, the Two Trees of Valinor, the Awakening of the Elves at Cuiviénen, the Great Journey, the forging of the Silmarils, and the Darkening of Valinor.",
      },
      {
        heading: "The Flight of the Noldor & Return to Beleriand (Parts 3A–3C)",
        body: "Now live in Parts 3A, 3B, and 3C: the Oath of Fëanor, the First Kinslaying at Alqualondë, the Crossing of the Helcaraxë, the Rising of the Sun and Moon, the Awakening of Men, and the rescue of Maedhros from Thangorodrim.",
      },
      {
        heading: "The Realms of Beleriand & Fall of Fingolfin (Parts 4A–4C — Live!)",
        body: "Now live in Parts 4A, 4B, and 4C: Nargothrond, the Hidden City of Gondolin, Eöl and Maeglin, the Coming of Men into Beleriand, the Battle of Sudden Flame (Dagor Bragollach), and High King Fingolfin's legendary duel with Morgoth.",
      },
      {
        heading: "The Three Great Tales & Downfall of Númenor (Parts V–IX)",
        body: "Now live in Parts 5A, 5B, and 5C: Beren & Lúthien, Finrod vs. Sauron, and the Battle of Unnumbered Tears — plus The Children of Húrin in 12 Minutes! In production next: the full canonical Part VI edition of Túrin Turambar, the Fall of Gondolin, the War of Wrath, and the Downfall of Númenor.",
      },
    ],
  },
  {
    slug: "gandalf-true-origin-olorin",
    title: "Where Did Gandalf Actually Come From? Olórin of Valinor Explained",
    seoTitle: "Gandalf's True Origin (Olórin & The Istari) Explained | Chronicles of Arda",
    description:
      "Gandalf was never a mortal human wizard. Discover his ancient angelic origin as Olórin in Valinor, his mentor Nienna, and why Eru sent him back as Gandalf the White.",
    category: "Characters & Origins",
    readTime: "6 min read",
    youtubeId: "miHy96FETiU",
    image: "/images/plates/valinor.jpg",
    sections: [
      {
        heading: "Wisest of the Maiar in the Gardens of Lórien",
        body: "Long before the Shire or the One Ring existed, Gandalf existed before the creation of the world as Olórin — a Maia spirit of the same angelic order as Sauron and the Balrogs. In Valinor he walked unseen among the Elves, inspiring fair visions and quiet courage.",
      },
      {
        heading: "Student of Nienna, Lady of Pity",
        body: "Unlike Saruman (who studied craft under Aulë and grew obsessed with power), Olórin learned pity and endurance from Nienna — the very mercy that later moved him to spare Gollum and trust Hobbits to carry the Ring.",
      },
      {
        heading: "Why Gandalf Returned as the White (Letter #156)",
        body: "In Letter #156, J.R.R. Tolkien explicitly clarifies that after Gandalf died slaying Durin's Bane atop Zirakzigil, the Valar could not send him back — Eru Ilúvatar himself intervened, returning Olórin with greater authority and wisdom to finish the War of the Ring.",
      },
    ],
    faqs: [
      { q: "Was Gandalf an angel?", a: "Yes — in Tolkien's letters, he describes the Maiar (including Gandalf, Saruman, Radagast, the Blue Wizards, Sauron, and Balrogs) as angelic spirits clothed in mortal bodies." },
      { q: "Why did Gandalf fear going to Middle-earth?", a: "Unfinished Tales reveals Olórin initially protested that he was too weak and feared Sauron — which Manwë declared was the exact reason he should go." },
    ],
  },
  {
    slug: "galadriel-8000-year-history",
    title: "Galadriel's 8,000-Year History: From the Two Trees to Lothlórien",
    seoTitle: "Galadriel Full Lore & History (Valinor to Third Age) | Chronicles of Arda",
    description:
      "Older than the Sun and Moon itself: trace Galadriel's complete canonical journey across Valinor, Fëanor's rivalry, Doriath, Eregion, and Lothlórien.",
    category: "Characters & Origins",
    readTime: "7 min read",
    youtubeId: "z0isUVqBGqI",
    image: "/images/explainer_galadriel.jpg",
    sections: [
      {
        heading: "Born Beneath Telperion & Laurelin",
        body: "Galadriel (originally Artanis / Nerwen) was born in Valinor during the Years of the Trees — making her older than the Sun, the Moon, and the entire race of Men. Her golden-silver hair seemed to trap the mingled light of the Two Trees, inspiring Fëanor to create the Silmarils.",
      },
      {
        heading: "The Three Strands Denied to Fëanor — And Gifted to Gimli",
        body: "Perceiving darkness in Fëanor's heart, Galadriel refused his plea for a single strand of her hair three separate times. More than seven thousand years later in Lothlórien, she freely gifted three strands to Gimli the Dwarf — healing millennia of Elf-Dwarf distrust.",
      },
      {
        heading: "Passing the Test of the One Ring",
        body: "Galadriel left Valinor longing to rule a realm of her own. Yet when Frodo offered her the One Ring in the Third Age, she finally passed the ultimate test — choosing to 'diminish, and go into the West' rather than become a dark Queen.",
      },
    ],
    faqs: [
      { q: "How old was Galadriel in The Lord of the Rings?", a: "Over 8,300 solar years old — born around YT 1362 in Valinor, long before the First Sunrise." },
    ],
  },
  {
    slug: "balrogs-fallen-angels-explained",
    title: "Balrogs Explained: Fallen Angels of Fire & Shadow",
    seoTitle: "Balrogs Explained: Origin, Gothmog & Wings Debate | Chronicles of Arda",
    description:
      "What exactly was Durin's Bane? Uncover the First Age origin of the Balrogs (Valaraukar), their Lord Gothmog, and Tolkien's Letter #211 on their shadow wings.",
    category: "Dark Lords",
    readTime: "6 min read",
    youtubeId: "ofrKNpKxs6M",
    image: "/images/plates/angband.jpg",
    sections: [
      {
        heading: "Corrupted Maiar of Flame",
        body: "Balrogs ('Demons of Might' — Valaraukar in Quenya) were not monsters bred in pits like Orcs or Trolls. They were angelic Maiar spirits of fire whom Melkor seduced into his service before the world was even shaped.",
      },
      {
        heading: "How Many Balrogs Ever Existed?",
        body: "In his earliest 1917 drafts of The Fall of Gondolin, Tolkien imagined hundreds of Balrogs. In his mature later writings (Morgoth's Ring), he drastically elevated their terrifying power — noting there were never more than three, or at most seven, in all of history!",
      },
      {
        heading: "Gothmog & The Final Survivor in Moria",
        body: "Led by Gothmog, Lord of Balrogs, they ambushed Fëanor in Part 3C and slew both Fingon and Ecthelion during the Fall of Gondolin. Nearly all perished in the War of Wrath — save one that fled deep beneath the roots of Khazad-dûm, becoming Durin's Bane.",
      },
    ],
    faqs: [
      { q: "Did Balrogs really have physical wings?", a: "In Fellowship of the Ring, Tolkien writes first of shadow 'like two vast wings' (a simile) and later 'its wings were spread from wall to wall' — sparking Tolkien fandom's most famous ongoing debate." },
    ],
  },
  {
    slug: "ungoliant-void-spider-explained",
    title: "What Was Ungoliant? The Void Spirit That Terrified Morgoth",
    seoTitle: "Ungoliant Explained: Origin, Two Trees & Shelob | Chronicles of Arda",
    description:
      "Not even the Valar knew where Ungoliant came from. Explore the primordial weaver of Unlight who drank the Two Trees dry and nearly devoured Morgoth himself.",
    category: "Dark Lords",
    readTime: "5 min read",
    youtubeId: "NFRji8Hzvq4",
    image: "/images/plates/silmarils.jpg",
    sections: [
      {
        heading: "An Enigma Out of the Outer Darkness",
        body: "In the dark ravines of Avathar south of Valinor dwelt Ungoliant — a monstrous spirit in spider-form who spun webs of 'Unlight', an active darkness that swallowed sight itself. The Eldar knew not whence she came, guessing she descended from the darkness around Arda before Melkor's rebellion.",
      },
      {
        heading: "The Poisoning of Telperion & Laurelin",
        body: "Allied with Melkor by a promise of endless feast, Ungoliant drained the glowing sap of the Two Trees and drank dry the Wells of Varda, swelling to a size so hideous that even Melkor grew afraid.",
      },
      {
        heading: "The Cry of Morgoth & Shelob's Lineage",
        body: "At Lammoth, Ungoliant bound Morgoth in black webs demanding the Silmarils — forcing the First Dark Lord to emit an agonized shriek that summoned his Balrogs from Angband. Fleeing south, Ungoliant spawned the terrible spiders of Nan Dungortheb — including Shelob of Cirith Ungol.",
      },
    ],
  },
  {
    slug: "beren-and-luthien-explained",
    title: "Beren and Lúthien: The Heart of Tolkien's Entire Mythology",
    seoTitle: "Beren and Lúthien Summary & Lore Guide | Chronicles of Arda",
    description:
      "Inscribed on J.R.R. Tolkien and Edith Tolkien's own gravestone: discover the epic First Age quest to steal a Silmaril from Morgoth's Iron Crown.",
    category: "Three Great Tales",
    readTime: "6 min read",
    youtubeId: "lWfAHZZ_LIY",
    image: "/images/part5a.jpg",
    sections: [
      {
        heading: "The Mortal Ranger & The Immortal Daughter of a Maia",
        body: "Beren, last outlaw of the House of Bëor, wandered through the enchanted Girdle of Melian into Doriath and beheld Lúthien Tinúviel dancing among hemlock blossoms. King Thingol demanded an impossible bride-price: a Silmaril pried directly from Morgoth's Iron Crown.",
      },
      {
        heading: "Songs of Power Against Sauron & Morgoth",
        body: "With Finrod Felagund and Huan the Hound of Valinor, Beren and Lúthien overcame Sauron at Tol-in-Gaurhoth — and Lúthien herself sang Morgoth and his entire court into enchanted sleep in the deepest throne room of Angband, winning one Silmaril back into the light.",
      },
      {
        heading: "The Direct Ancestors of Elrond, Arwen & Aragorn",
        body: "Through their son Dior and granddaughter Elwing, the union of Beren and Lúthien flowed directly into Eärendil, Elrond, Elros, Arwen, and Aragorn — echoing thousands of years later when Aragorn sang their tale on Weathertop.",
      },
    ],
  },
  {
    slug: "fall-of-gondolin-explained",
    title: "The Fall of Gondolin: Secret White City of King Turgon",
    seoTitle: "The Fall of Gondolin Explained | Chronicles of Arda",
    description:
      "Hidden behind seven gates in the Encircling Mountains for nearly 400 years — explore Tuor's coming, Maeglin's betrayal, and Glorfindel's heroic sacrifice.",
    category: "Three Great Tales",
    readTime: "6 min read",
    youtubeId: "ofrKNpKxs6M",
    image: "/images/plates/gondolin.jpg",
    sections: [
      {
        heading: "Ulmo's Secret Counsel",
        body: "Guided in a dream by Ulmo, Lord of Waters, King Turgon built Gondolin in the hidden valley of Tumladen in the image of Tirion upon Túna. Guarded by the Eagles of Thorondor, it outlasted every other Noldorin realm in Beleriand.",
      },
      {
        heading: "Maeglin's Betrayal & The Balrog Assault",
        body: "Captured by Morgoth's spies and consumed by jealous longing for Idril, Maeglin revealed Gondolin's secret location. Morgoth unleashed hosts of Orcs, fire-drakes, and Balrogs during the Midsummer Feast of the Gates of Summer.",
      },
      {
        heading: "Ecthelion, Glorfindel & The Escape of Eärendil",
        body: "In the burning squares, Ecthelion slew Gothmog at the Fountain of the King, while Glorfindel sacrificed himself battling a Balrog on the mountain pass so Tuor, Idril, and young Eärendil could escape — earning Glorfindel resurrection and return to Middle-earth in the Second Age!",
      },
    ],
  },
  {
    slug: "downfall-of-numenor-akallabeth",
    title: "The Downfall of Númenor (Akallabêth): Tolkien's Atlantis",
    seoTitle: "The Fall of Númenor (Akallabêth) Explained | Chronicles of Arda",
    description:
      "How the greatest kingdom of Men was gifted a star-shaped island by the Valar, corrupted from within by Sauron, and swallowed by the reshaping of the world.",
    category: "Second Age",
    readTime: "7 min read",
    youtubeId: "yaSCRJJ5kic",
    image: "/images/plates/numenor.jpg",
    sections: [
      {
        heading: "The Gift of the Star-Shaped Isle",
        body: "As reward for the Edain who stood beside the Elves in the War of Wrath, the Valar raised the five-pointed island of Númenor in the Great Sea. Elros Tar-Minyatur — twin brother of Elrond — ruled as its first King, granting his people centuries of wisdom and vitality.",
      },
      {
        heading: "Sauron's Captive Deception",
        body: "Over three thousand years, pride and fear of death corroded Númenor's kings. When proud King Ar-Pharazôn sailed in unmatched might and forced Sauron to surrender as a 'prisoner', Sauron quietly corrupted the King's court into building a dark temple to Melkor and burning the White Tree Nimloth.",
      },
      {
        heading: "The Bending of the Seas & Escape of the Faithful",
        body: "When Ar-Pharazôn's Great Armament broke the Ban of the Valar and set foot on Aman, Eru Ilúvatar himself reshaped the world from flat to round — swallowing Númenor beneath the waves and removing Valinor onto the Straight Road. Only Elendil and his sons Isildur and Anárion escaped in nine ships to found Arnor and Gondor.",
      },
    ],
    faqs: [
      { q: "Who founded Gondor and Arnor?", a: "Elendil and his sons Isildur and Anárion — leaders of the Faithful Númenóreans who escaped the Drowning of Númenor carrying a seedling of the White Tree and the seven Palantíri." },
    ],
  },
  {
    slug: "tom-bombadil-mystery-explained",
    title: "Who Is Tom Bombadil? Every Canon Clue & Tolkien's Letters",
    seoTitle: "Who Is Tom Bombadil? Every Clue & Letter #144 Explained | Chronicles of Arda",
    description:
      "Older than the river and the trees, and untouched by the One Ring: explore what J.R.R. Tolkien actually wrote about Tom Bombadil in Letter #144 and Letter #153.",
    category: "Mysteries",
    readTime: "6 min read",
    youtubeId: "Jk752IYkGPs",
    image: "/images/plates/doriath.jpg",
    sections: [
      {
        heading: "Eldest and Fatherless",
        body: "Tom Bombadil tells Frodo he remembers the first raindrop and the first acorn before the Dark Lord came from Outside. When he slips the One Ring onto his finger, he neither vanishes nor feels its pull — he laughs and makes the Ring itself disappear.",
      },
      {
        heading: "Tolkien's Deliberate Enigma (Letter #144)",
        body: "Fans have guessed Bombadil is Eru Ilúvatar, a Vala like Aulë, or an embodiment of the Music of the Ainur. Yet in Letter #144 and #153, Tolkien explicitly ruled out Tom being Eru — explaining that every true mythology needs an intentional unsolved mystery representing pure, non-possessive delight in creation.",
      },
    ],
    faqs: [
      { q: "Why didn't the Council of Elrond give the One Ring to Tom Bombadil?", a: "Gandalf warns that Tom would simply forget about the Ring or misplace it — and if Sauron conquered all else, even Tom would fall last, as he was first." },
    ],
  },
  {
    slug: "turin-turambar-children-of-hurin",
    title: "Túrin Turambar & The Curse of Morgoth (The Children of Húrin)",
    seoTitle: "Túrin Turambar & The Children of Húrin Explained | Chronicles of Arda",
    description:
      "Tolkien's darkest First Age tragedy: Morgoth's curse upon Húrin's house, the Black Sword Gurthang, the fall of Nargothrond, and the slaying of Glaurung.",
    category: "Three Great Tales",
    readTime: "7 min read",
    youtubeId: "ofrKNpKxs6M",
    image: "/images/plates/nargothrond.jpg",
    sections: [
      {
        heading: "Morgoth's Seat Upon Thangorodrim",
        body: "After Húrin defied Morgoth to his face following the Battle of Unnumbered Tears, Morgoth chained him to a stone chair atop Thangorodrim and cursed him to watch every grief that befell his son Túrin and daughter Niënor.",
      },
      {
        heading: "Gurthang, Nargothrond & Glaurung the Dragon",
        body: "Wielding the meteoric black sword Gurthang, Túrin became Beleriand's mightiest mortal warrior — yet pride and Morgoth's malice turned every triumph to ash until his final ambush slaying Glaurung, Father of Dragons, at Cabed-en-Aras.",
      },
    ],
  },
  {
    slug: "blue-wizards-alatar-pallando",
    title: "What Happened to the Two Blue Wizards (Alatar & Pallando)?",
    seoTitle: "The Two Blue Wizards (Alatar & Pallando) Explained | Chronicles of Arda",
    description:
      "Gandalf, Saruman, and Radagast stayed in the West — discover what Tolkien wrote in Unfinished Tales, Letter #268, and Peoples of Middle-earth about the two missing Blue Wizards.",
    category: "Mysteries",
    readTime: "5 min read",
    youtubeId: "miHy96FETiU",
    image: "/images/plates/valinor.jpg",
    sections: [
      {
        heading: "Chosen by Oromë for the Far East",
        body: "Alatar and Pallando were Maiar of Oromë the Hunter who accompanied Saruman into the vast eastern lands of Rhûn. Saruman eventually returned west alone — while the Blue Wizards vanished from Gondorian chronicles.",
      },
      {
        heading: "Tolkien's Late Revision: Darkness-Slayer & East-Helper",
        body: "In Letter #211 Tolkien once worried they founded secret magical cults, yet in his late writings (HoME Vol. 12) he renamed them Morinehtar ('Darkness-Slayer') and Rómestámo ('East-Helper'), crediting them with rallying eastern rebellions so Sauron's armies could never overwhelm the West!",
      },
    ],
  },
  {
    slug: "war-of-wrath-sinking-of-beleriand",
    title: "The War of Wrath: Ancalagon the Black & The Sinking of Beleriand",
    seoTitle: "The War of Wrath Explained: Eärendil, Ancalagon & Morgoth's Defeat | Chronicles of Arda",
    description:
      "The greatest battle in Tolkien's history: the Host of Valinor marches east, winged dragons darken the sky, Eärendil slays Ancalagon, and an entire continent sinks beneath the sea.",
    category: "Elder Days",
    readTime: "7 min read",
    youtubeId: "yaSCRJJ5kic",
    image: "/images/plates/iron_crown.jpg",
    sections: [
      {
        heading: "Eärendil's Voyage & The Host of Valinor",
        body: "Bearing a Silmaril upon his brow, Eärendil pierced the Shadowy Seas to Valinor and pleaded for mercy on behalf of Elves and Men. Moved to pity, the Valar unleashed the Host of the West — Vanyar, loyal Noldor, and Maiar led by Eönwë.",
      },
      {
        heading: "Ancalagon the Black & The Breaking of Thangorodrim",
        body: "As Morgoth's desperate last stroke, winged fire-drakes poured from Angband led by colossal Ancalagon the Black. For a full day and night, Eärendil aboard flying Vingilot fought alongside Thorondor and the Great Eagles until Ancalagon crashed upon Thangorodrim, shattering the volcanic peaks.",
      },
      {
        heading: "The Cataclysm That Reshaped Middle-earth",
        body: "So colossal was the clash of divine powers that nearly all of Beleriand cracked and sank beneath the Great Sea — leaving only Lindon and the Blue Mountains as the western coastline seen in The Lord of the Rings.",
      },
    ],
    faqs: [
      { q: "Why isn't Beleriand on The Lord of the Rings map?", a: "Because Beleriand broke apart and sank beneath the Belegaer Sea at the end of the First Age during the War of Wrath!" },
    ],
  },
];

export const MEMBERSHIP_TIERS = [
  {
    id: "lorekeeper",
    name: "Lorekeeper",
    priceMonthly: 4,
    priceAnnual: 3,
    badge: "Early Access",
    stripeUrl: process.env.NEXT_PUBLIC_STRIPE_LOREKEEPER_URL || "",
    perks: [
      "48-hour early access to every new Silmarillion Part (Part V: Beren & Lúthien next!)",
      "Ad-free 4K downloads + full 15-language audio packs",
      "Instant access to the 17-Page Collector's Art Book & 4K Wallpaper Vault",
      "Syncs with YouTube Channel Memberships when unlocked",
    ],
  },
  {
    id: "chronicler",
    name: "Chronicler",
    priceMonthly: 10,
    priceAnnual: 8,
    badge: "Most Popular",
    featured: true,
    stripeUrl: process.env.NEXT_PUBLIC_STRIPE_CHRONICLER_URL || "",
    perks: [
      "Everything in Lorekeeper",
      "Exclusive monthly 20–30 min Deep-Dive Lore Explainers",
      "Vote on which characters & battles get standalone Explainers next",
      "Your name featured in the closing credits of every Part",
    ],
  },
  {
    id: "valar-patron",
    name: "Valar Patron",
    priceMonthly: 25,
    priceAnnual: 20,
    badge: "Executive Producer",
    stripeUrl: process.env.NEXT_PUBLIC_STRIPE_PATRON_URL || "",
    perks: [
      "Everything in Chronicler",
      "Executive Producer credit on Parts V–IX & Phase 3 Feature Film",
      "Early screening access to our Phase 3 Cinema Feature Film cuts",
      "Permanent 20% VIP discount on Chronicles of Arda merch & jewelry",
    ],
  },
];

export interface CharacterProfile {
  id: string;
  name: string;
  title: string;
  house: "Valar" | "Noldor" | "Teleri & Sindar" | "Shadow";
  era: string;
  image: string;
  bio: string;
  episodeId: string;
}

export const CHARACTERS: CharacterProfile[] = [
  {
    id: "melkor",
    name: "Melkor (Morgoth)",
    title: "The First Dark Lord · Rebel of the Ainur",
    house: "Shadow",
    era: "Before Time · Years of the Trees",
    image: "/images/merch_melkor.jpg",
    bio: "Mightiest of the Ainur before his fall, Melkor wove discord into the Great Music, toppled the Two Lamps, slew the Two Trees with Ungoliant, and stole the Silmarils.",
    episodeId: "tN6g2emuL1U",
  },
  {
    id: "feanor",
    name: "Fëanor, Spirit of Fire",
    title: "High Prince of the Noldor · Forger of the Silmarils",
    house: "Noldor",
    era: "Years of the Trees",
    image: "/images/merch_feanor.jpg",
    bio: "Greatest craftsman of all the Children of Ilúvatar, who captured the light of Telperion and Laurelin in three imperishable jewels and swore the Oath that shaped the First Age.",
    episodeId: "NFRji8Hzvq4",
  },
  {
    id: "galadriel",
    name: "Galadriel",
    title: "Lady of Golden Light · Princess of Finarfin's House",
    house: "Noldor",
    era: "Years of the Trees · First–Third Age",
    image: "/images/merch_galadriel.jpg",
    bio: "Born beneath the light of the Two Trees, her golden hair inspired Fëanor's Silmarils. Proud and wise, she crossed the Grinding Ice into Middle-earth.",
    episodeId: "-5O4ggfSyQU",
  },
  {
    id: "manwe",
    name: "Manwë Súlimo",
    title: "Elder King of Arda · Lord of the Winds",
    house: "Valar",
    era: "Before Time · Undying Lands",
    image: "/images/part1a.jpg",
    bio: "Dearest to Ilúvatar among the Ainur, Manwë rules atop Taniquetil beside Varda, Queen of the Stars, commanding the winds and the Great Eagles.",
    episodeId: "tN6g2emuL1U",
  },
  {
    id: "yavanna",
    name: "Yavanna Kementári",
    title: "Queen of the Earth · Singer of the Two Trees",
    house: "Valar",
    era: "Years of the Lamps & Trees",
    image: "/images/part1b.jpg",
    bio: "Giver of Fruits and creator of Telperion and Laurelin, whose prayer to Ilúvatar awakened the Shepherds of the Trees — the Ents.",
    episodeId: "H4-16R375VQ",
  },
  {
    id: "thingol",
    name: "King Elu Thingol & Melian",
    title: "Lord of Doriath & The Maia Queen",
    house: "Teleri & Sindar",
    era: "Years of the Trees · First Age",
    image: "/images/part2a.jpg",
    bio: "Enchanted in the starlit woods of Nan Elmoth, Thingol and Melian founded the hidden forest kingdom of Doriath protected by the Girdle of Melian.",
    episodeId: "-5O4ggfSyQU",
  },
];

export const TIMELINE_EVENTS = [
  { age: "Before Time", title: "The Music of the Ainur (Ainulindalë)", part: "Part 1A (Live)", youtubeId: "tN6g2emuL1U", summary: "Eru Ilúvatar unveils the Three Themes; Melkor introduces the First Discord; Eä is spoken into being." },
  { age: "Years of the Lamps", title: "Illuin, Ormal & The Spring of Arda", part: "Part 1B (Live)", youtubeId: "H4-16R375VQ", summary: "The Valar raise the Two Lamps on Middle-earth until Melkor casts them down and the Valar retreat west to Valinor." },
  { age: "Years of the Trees", title: "Telperion, Laurelin & The Secret of the Dwarves", part: "Part 1B (Live)", youtubeId: "H4-16R375VQ", summary: "Yavanna sings the Two Trees into bloom; Aulë crafts the Seven Fathers of the Dwarves in secret." },
  { age: "Years of the Trees", title: "The Awakening of the Elves at Cuiviénen", part: "Part 2A (Live)", youtubeId: "-5O4ggfSyQU", summary: "The Firstborn awaken beneath Varda's new stars; the Valar besiege Utumno and chain Melkor for three ages." },
  { age: "Years of the Trees", title: "The Forging of the Silmarils & Darkening of Valinor", part: "Part 2B (Live)", youtubeId: "NFRji8Hzvq4", summary: "Fëanor crafts the Three Jewels; Melkor and Ungoliant poison the Two Trees and flee across the sea." },
  { age: "First Age · Dawn", title: "The Flight of the Noldor & Crossing of the Helcaraxë", part: "Part 3A (Live)", youtubeId: "J90DeyDUs5Q", summary: "The Oath of Fëanor, the First Kinslaying at Alqualondë, the Doom of Mandos, and Fingolfin's march across the Grinding Ice." },
  { age: "First Age · Years of the Sun", title: "The Rising of Sun & Moon and Awakening of Men", part: "Part 3B (Live)", youtubeId: "QU69sfNdflQ", summary: "The last flower of Telperion and golden fruit of Laurelin sail the skies; mortal Men awaken in Hildórien." },
  { age: "First Age · Siege of Angband", title: "Return of the Noldor & Rescue of Maedhros", part: "Part 3C (Live)", youtubeId: "ofrKNpKxs6M", summary: "Fëanor falls against the Balrogs, Fingon rescues Maedhros from Thangorodrim, and the Siege of Angband begins." },
  { age: "First Age · Hidden Realms", title: "The Realms of Beleriand & Hidden City of Gondolin", part: "Part 4A (Live)", youtubeId: "jPDPye9BqSo", summary: "Ulmo guides Finrod to carve Nargothrond and King Turgon to raise the secret white city of Gondolin." },
  { age: "First Age · Coming of Men", title: "The Curse of Maeglin & Awakening of the Edain", part: "Part 4B (Live)", youtubeId: "r8ZqjwglGn4", summary: "Aredhel meets Eöl the Dark Elf in Nan Elmoth, while Bëor, Haleth, and Hador lead mortal Men into Beleriand." },
  { age: "First Age · High Drama", title: "Dagor Bragollach & Fingolfin vs. Morgoth", part: "Part 4C (Live)", youtubeId: "ltoD0B0b1UU", summary: "Morgoth breaks the Siege of Angband in rivers of flame, and High King Fingolfin challenges the Dark Lord in single combat." },
  { age: "First Age · Great Tales", title: "Beren & Lúthien: The Quest of the Silmaril", part: "Part 5A & 5B (Live)", youtubeId: "lWfAHZZ_LIY", summary: "Beren and Lúthien overcome Sauron at Tol-in-Gaurhoth and sing Morgoth to sleep in Angband to win a Silmaril." },
  { age: "First Age · Great Tales", title: "Nírnaeth Arnoediad: The Battle of Unnumbered Tears", part: "Part 5C (Live)", youtubeId: "3y6PQiePLx4", summary: "The Union of Maedhros marches on Angband, Easterling treachery breaks the field, and Húrin makes his immortal last stand." },
  { age: "First Age · Great Tales", title: "The Children of Húrin (Túrin Turambar & Glaurung)", part: "Parts 6A–6C (Live)", youtubeId: "1_2ViEDWM0g", summary: "Morgoth's curse pursues Húrin's children across Doriath, Nargothrond, and Brethil until Túrin faces Glaurung Father of Dragons." },
  { age: "First Age · Finale", title: "The Ruin of Doriath, Fall of Gondolin & War of Wrath", part: "Parts 7A–7C (Live)", youtubeId: "5pPhSyvTeYY", summary: "The Nauglamír shatters Doriath, Tuor warns the Hidden City before Gondolin falls, and Eärendil sails Vingilot to summon the Host of the Valar." },
  { age: "Second Age · Akallabêth", title: "The Rise & Downfall of Númenor", part: "Parts 8A–8C (Live)", youtubeId: "Hq5p2eiWDQw", summary: "Númenor rises as the Star-isle of the Edain until captive Sauron corrupts Ar-Pharazôn and Eru Ilúvatar bends the world beneath the sea." },
];

export const SLEEP_MARATHON = {
  title: "The Silmarillion Illustrated — 3 Hours to Fall Asleep & Study To",
  subtitle: "Parts 1 & 2 Complete · Soft Rain Ambience & British Chronicler Narration",
  duration: "2:55:19",
  youtubeId: "LuJ-OlYzOlI",
  thumb: "/images/plates/nargothrond.jpg",
};

export const BOOKS_AND_THEMES = {
  books: [
    { id: "book-1", label: "Book I · Ainulindalë & Valaquenta", parts: "Part 1A", status: "Live", youtubeId: "tN6g2emuL1U", desc: "The Music of the Ainur, the First Discord of Melkor, and the Lords of the Valar." },
    { id: "book-2", label: "Book II · Years of the Trees & The Silmarils", parts: "Parts 1B, 2A, 2B", status: "Live", youtubeId: "NFRji8Hzvq4", desc: "The Two Lamps, Two Trees of Valinor, Awakening of the Elves, Fëanor, and Ungoliant." },
    { id: "book-3", label: "Book III · Flight of the Noldor & Fall of Fingolfin", parts: "Parts 3A–3C & 4A–4C (Live)", status: "Live", youtubeId: "ltoD0B0b1UU", desc: "The Oath of Fëanor, the Grinding Ice, Gondolin, the Coming of Men, and Fingolfin's duel with Morgoth." },
    { id: "book-4", label: "Book IV · The Three Great Tales & War of Wrath", parts: "Parts 5A–5C, 6A–6C & 7A–7C (Live)", status: "Live", youtubeId: "lWfAHZZ_LIY", desc: "Beren & Lúthien, Nírnaeth Arnoediad, Túrin Turambar, the Fall of Gondolin, and the War of Wrath." },
    { id: "book-5", label: "Book V · Akallabêth & Rings of Power", parts: "Parts 8A–8C (Live) & Part 9 (Finishing)", status: "Live", youtubeId: "Hq5p2eiWDQw", desc: "The Downfall of Númenor, Sauron's Deception, the Forging of the Rings, and the War of the Ring." },
  ],
  themes: [
    { id: "dark-lords", name: "Dark Lords & Cosmic Evil", query: "Morgoth, Sauron, Ungoliant & Balrogs", videoId: "L0cgsva3dyw", tag: "Top Search Hook" },
    { id: "relics", name: "Great Relics & Artifacts", query: "The Silmarils, Two Trees, Lamps & Rings", videoId: "NFRji8Hzvq4", tag: "High Retention" },
    { id: "heroes", name: "Elven Princes & Great Houses", query: "Fëanor, Fingolfin, Galadriel, Thingol & Melian", videoId: "z0isUVqBGqI", tag: "Fan Favorite" },
    { id: "sleep-study", name: "Sleep & Study Lore Marathons", query: "3-Hour Soft Rain & British Narrator Editions", videoId: "LuJ-OlYzOlI", tag: "4,000h Watch Time" },
    { id: "explainers", name: "LOTR Bridge & Deep-Dive Explainers", query: "7 Beings Older Than Sauron, Morgoth, Galadriel & Children of Húrin", videoId: "WDzWglZf7aI", tag: "Evergreen SEO" },
  ],
  courses: [
    {
      id: "silmarillion-demystified",
      track: "Lore & Worldbuilding",
      title: "The Silmarillion Demystified: Complete Guided Companion",
      price: "$39",
      modules: "6 Visual Modules · Maps, Family Trees & Pronunciation",
      desc: "Master every name, realm, and age of Tolkien's First Age with interactive timelines, chapter breakdowns, and quizzes.",
    },
    {
      id: "mythic-worldbuilding",
      track: "Lore & Worldbuilding",
      title: "Mythic Worldbuilding Masterclass for Writers & Game Masters",
      price: "$69",
      modules: "8 Modules · Creation Myths, Tragic Arcs & Deep History",
      desc: "Learn how to craft multi-age mythologies, unforgettable relics, and layered histories for fantasy novels and tabletop campaigns.",
    },
    {
      id: "local-ai-cinema",
      track: "Creator Studio Academy",
      title: "Build Your Own Illustrated Cinema Channel Locally ($0 Cloud GPU)",
      price: "$149",
      modules: "10 Hands-On Modules · Mac + RTX 3090 Pipeline, 15 Languages & Monetization",
      desc: "The complete behind-the-scenes blueprint of MovieTime Studio: character continuity, local video generation, neural narration, viral Shorts funnels, and Shopify merch.",
    },
  ],
};

export const MERCH_ITEMS = [
  {
    title: "The Seven Wounds — Fingolfin vs. Morgoth Heavyweight Hoodie",
    price: "$58",
    compareAt: "$68",
    badge: "NEW DROP · 480GSM",
    giveawayBonus: "+50 Giveaway Tickets",
    category: "Collector Streetwear · Hoodies",
    image: "/images/merch_fingolfin_duel_hoodie.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Doors of Durin — 'Speak Friend & Enter' Mithril-Silver Heavy Tee",
    price: "$36",
    compareAt: "$42",
    badge: "NEW DROP · 280GSM",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Collector Streetwear · Tees",
    image: "/images/merch_doors_of_durin_tee.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "The Three Silmarils — Star of Fëanor Gold-Foil Crewneck",
    price: "$52",
    compareAt: "$62",
    badge: "NEW DROP · 450GSM",
    giveawayBonus: "+50 Giveaway Tickets",
    category: "Collector Streetwear · Crewnecks",
    image: "/images/merch_oath_of_feanor_crewneck.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Servant of the Secret Fire — Khazad-dûm Vintage Acid-Wash Tee",
    price: "$36",
    compareAt: "$42",
    badge: "NEW DROP · VINTAGE WASH",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Collector Streetwear · Tees",
    image: "/images/merch_balrog_flame_tee.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Illuminated Map of Beleriand — XL Gold-Foil Collector Desk Mat",
    price: "$34",
    compareAt: "$40",
    badge: "NEW DROP · XL STITCHED",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Desk Mats & Fine Art",
    image: "/images/merch_beleriand_deskmat.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Gondolin: The Hidden City — Gallery Framed Museum Art Print",
    price: "$64",
    compareAt: "$76",
    badge: "NEW DROP · ARCHIVAL",
    giveawayBonus: "+50 Giveaway Tickets",
    category: "Desk Mats & Fine Art",
    image: "/images/merch_gondolin_framed_poster.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Starlight Crest Heavyweight Hoodie",
    price: "$54",
    compareAt: "$64",
    badge: "CLASSIC EDITION",
    giveawayBonus: "+50 Giveaway Tickets",
    category: "Apparel & Hoodies",
    image: "/images/merch_hoodie.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "The Flame Imperishable — Heavyweight Tee",
    price: "$34",
    compareAt: "$40",
    badge: "CLASSIC EDITION",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Apparel & Hoodies",
    image: "/images/merch_feanor.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Lady of Golden Light — Fine Art Tee",
    price: "$34",
    compareAt: "$40",
    badge: "CLASSIC EDITION",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Apparel & Hoodies",
    image: "/images/merch_galadriel.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Lord of the Obsidian Crown — Hoodie",
    price: "$54",
    compareAt: "$64",
    badge: "CLASSIC EDITION",
    giveawayBonus: "+50 Giveaway Tickets",
    category: "Apparel & Hoodies",
    image: "/images/merch_melkor.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "Starlight Crest Engraved Pendant Necklace",
    price: "$49",
    compareAt: "$58",
    badge: "KEEPSAKE BOX",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Jewelry & Starlight Pendants",
    image: "/images/merch_pendant.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "The Two Trees — Panoramic Desk Mat",
    price: "$29",
    compareAt: "$34",
    badge: "CLASSIC EDITION",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Mugs, Desk Mats & Fine Art",
    image: "/images/merch_deskmat.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
  {
    title: "The Two Trees — 15oz Collector's Mug",
    price: "$19",
    compareAt: "$24",
    badge: "COLLECTOR MUG",
    giveawayBonus: "+25 Giveaway Tickets",
    category: "Mugs, Desk Mats & Fine Art",
    image: "/images/merch_mug.jpg",
    url: `${SITE.shopifyStore}/discount/ARDA15`,
  },
];
