export const SITE = {
  name: "Chronicles of Arda",
  tagline: "The Silmarillion Illustrated — Cinema Lore Series, Wiki & Inner Circle",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://chroniclesofarda.com",
  youtubeChannel: "https://www.youtube.com/@ChroniclesOfArdaTV",
  youtubeSubscribe: "https://www.youtube.com/@ChroniclesOfArdaTV?sub_confirmation=1",
  shopifyStore: process.env.NEXT_PUBLIC_SHOP_URL || "https://4hvdmj-rr.myshopify.com",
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
    thumb: "/images/part1a.jpg",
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
    thumb: "/images/part1b.jpg",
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
    thumb: "/images/part2a.jpg",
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
    thumb: "/images/part2b.jpg",
    languages: 15,
    summary:
      "Melkor walks free in Valinor, Fëanor forges the three imperishable Silmarils, and Ungoliant devours the light of the world.",
  },
];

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
    youtubeId: "tN6g2emuL1U",
    image: "/images/merch_melkor.jpg",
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
        heading: "From Melkor to Morgoth",
        body: "After toppling the Two Lamps and later devouring the Two Trees of Valinor with Ungoliant, Melkor stole the three Silmarils and fled to Angband. Fëanor named him Morgoth — the Black Foe of the World — and Sauron served merely as his chief captain.",
      },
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
    image: "/images/merch_feanor.jpg",
    sections: [
      {
        heading: "Light Captured Before the Sun and Moon",
        body: "Crafted from silima crystal at the height of Valinor's bliss, the three Silmarils held the blended radiance of Telperion and Laurelin. Even Varda hallowed them so that no mortal flesh or evil hand could touch them without being burned.",
      },
      {
        heading: "The Oath That Doomed the Noldor",
        body: "When Morgoth murdered High King Finwë at Formenos and fled with the jewels, Fëanor and his seven sons swore an unbreakable Oath calling upon Ilúvatar himself — binding them to pursue anyone, friend or foe, who withheld a Silmaril.",
      },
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
    image: "/images/merch_deskmat.jpg",
    sections: [
      {
        heading: "Yavanna's Greatest Song",
        body: "Upon the green mound of Ezellohar outside the golden gates of Valmar, Yavanna sang while Nienna watered the earth with tears. From the soil rose two slender saplings that grew into the greatest lights Arda ever knew: silver Telperion and golden Laurelin.",
      },
      {
        heading: "The Mingling of the Lights",
        body: "Each Tree waxed and waned over a twelve-hour cycle, and twice each day their silver and gold light mingled in shimmering twilight — the very light Fëanor preserved inside the Silmarils before Ungoliant poisoned their roots.",
      },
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
    image: "/images/part1a.jpg",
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
  },
  {
    slug: "first-age-timeline",
    title: "Complete First Age Timeline & Illustrated Watch Order",
    seoTitle: "The Silmarillion First Age Timeline & Watch Guide | Chronicles of Arda",
    description:
      "Follow every major turning point of the Elder Days from the Music of the Ainur to the War of Wrath in exact chronological watch order.",
    category: "Timeline",
    readTime: "5 min read",
    youtubeId: "-5O4ggfSyQU",
    image: "/images/part2a.jpg",
    sections: [
      {
        heading: "Years of the Lamps & Years of the Trees",
        body: "Covered in Parts 1A, 1B, 2A, and 2B: the Music of Creation, the Two Lamps, the Two Trees of Valinor, the Awakening of the Elves at Cuiviénen, the Great Journey, the forging of the Silmarils, and the Darkening of Valinor.",
      },
      {
        heading: "Years of the Sun (Parts III–VII)",
        body: "Beginning in Part III: the Flight of the Noldor, the Crossing of the Helcaraxë, the Rising of the Sun and Moon, the Realms of Beleriand, Beren & Lúthien, Túrin Turambar, the Fall of Gondolin, and the Voyage of Eärendil.",
      },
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
      "48-hour early access to every new Silmarillion Part",
      "Ad-free 4K downloads + full 15-language audio packs",
      "Instant access to the First Age Compendium & 4K Wallpaper Vault",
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
      "Executive Producer credit on Parts III–IX & Phase 3 Feature Film",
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
  { age: "Before Time", title: "The Music of the Ainur (Ainulindalë)", part: "Part 1A", youtubeId: "tN6g2emuL1U", summary: "Eru Ilúvatar unveils the Three Themes; Melkor introduces the First Discord; Eä is spoken into being." },
  { age: "Years of the Lamps", title: "Illuin, Ormal & The Spring of Arda", part: "Part 1B", youtubeId: "H4-16R375VQ", summary: "The Valar raise the Two Lamps on Middle-earth until Melkor casts them down and the Valar retreat west to Valinor." },
  { age: "Years of the Trees", title: "Telperion, Laurelin & The Secret of the Dwarves", part: "Part 1B", youtubeId: "H4-16R375VQ", summary: "Yavanna sings the Two Trees into bloom; Aulë crafts the Seven Fathers of the Dwarves in secret." },
  { age: "Years of the Trees", title: "The Awakening of the Elves at Cuiviénen", part: "Part 2A", youtubeId: "-5O4ggfSyQU", summary: "The Firstborn awaken beneath Varda's new stars; the Valar besiege Utumno and chain Melkor for three ages." },
  { age: "Years of the Trees", title: "The Forging of the Silmarils & Darkening of Valinor", part: "Part 2B", youtubeId: "NFRji8Hzvq4", summary: "Fëanor crafts the Three Jewels; Melkor and Ungoliant poison the Two Trees and flee across the sea." },
  { age: "First Age (Upcoming)", title: "The Flight of the Noldor & Rising of Sun and Moon", part: "Part 3 (In Production)", youtubeId: "", summary: "The Oath of Fëanor, the Kinslaying at Alqualondë, the Crossing of the Helcaraxë, and the dawn of the First Age." },
];

export const SLEEP_MARATHON = {
  title: "The Silmarillion Illustrated — 3 Hours to Fall Asleep & Study To",
  subtitle: "Parts 1 & 2 Complete · Soft Rain Ambience & British Chronicler Narration",
  duration: "2:55:19",
  youtubeId: "LuJ-OlYzOlI",
  thumb: "/images/part1a.jpg",
};

export const BOOKS_AND_THEMES = {
  books: [
    { id: "book-1", label: "Book I · Ainulindalë & Valaquenta", parts: "Part 1A", status: "Live", youtubeId: "tN6g2emuL1U", desc: "The Music of the Ainur, the First Discord of Melkor, and the Lords of the Valar." },
    { id: "book-2", label: "Book II · Years of the Trees & The Silmarils", parts: "Parts 1B, 2A, 2B", status: "Live", youtubeId: "NFRji8Hzvq4", desc: "The Two Lamps, Two Trees of Valinor, Awakening of the Elves, Fëanor, and Ungoliant." },
    { id: "book-3", label: "Book III · Flight of the Noldor & Beleriand", parts: "Parts 3 & 4", status: "In Production", youtubeId: "", desc: "The Oath of Fëanor, the Grinding Ice, Rising of Sun & Moon, and the Realms of Beleriand." },
    { id: "book-4", label: "Book IV · The Three Great Tales", parts: "Parts 5, 6 & 7", status: "Upcoming", youtubeId: "", desc: "Beren & Lúthien, Túrin Turambar, the Fall of Gondolin, and the War of Wrath." },
    { id: "book-5", label: "Book V · Akallabêth & Rings of Power", parts: "Parts 8 & 9", status: "Upcoming", youtubeId: "", desc: "The Downfall of Númenor, Sauron's Deception, and the Forging of the Rings." },
  ],
  themes: [
    { id: "dark-lords", name: "Dark Lords & Cosmic Evil", query: "Morgoth, Sauron, Ungoliant & Balrogs", videoId: "tN6g2emuL1U", tag: "Top Search Hook" },
    { id: "relics", name: "Great Relics & Artifacts", query: "The Silmarils, Two Trees, Lamps & Rings", videoId: "NFRji8Hzvq4", tag: "High Retention" },
    { id: "heroes", name: "Elven Princes & Great Houses", query: "Fëanor, Fingolfin, Galadriel, Thingol & Melian", videoId: "-5O4ggfSyQU", tag: "Fan Favorite" },
    { id: "sleep-study", name: "Sleep & Study Lore Marathons", query: "3-Hour Soft Rain & British Narrator Editions", videoId: "LuJ-OlYzOlI", tag: "4,000h Watch Time" },
    { id: "explainers", name: "20–30 Min Deep-Dive Explainers", query: "Single-topic lore documentaries & character studies", videoId: "H4-16R375VQ", tag: "Evergreen SEO" },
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
    title: "Starlight Crest Heavyweight Hoodie",
    price: "$54",
    category: "Apparel & Hoodies",
    image: "/images/merch_hoodie.jpg",
    url: `${SITE.shopifyStore}/collections/apparel-hoodies`,
  },
  {
    title: "The Flame Imperishable — Heavyweight Tee",
    price: "$34",
    category: "Apparel & Hoodies",
    image: "/images/merch_feanor.jpg",
    url: `${SITE.shopifyStore}/collections/apparel-hoodies`,
  },
  {
    title: "Lady of Golden Light — Fine Art Tee",
    price: "$34",
    category: "Apparel & Hoodies",
    image: "/images/merch_galadriel.jpg",
    url: `${SITE.shopifyStore}/collections/apparel-hoodies`,
  },
  {
    title: "Lord of the Obsidian Crown — Hoodie",
    price: "$54",
    category: "Apparel & Hoodies",
    image: "/images/merch_melkor.jpg",
    url: `${SITE.shopifyStore}/collections/apparel-hoodies`,
  },
  {
    title: "Starlight Crest Engraved Pendant Necklace",
    price: "$49",
    category: "Jewelry & Starlight Pendants",
    image: "/images/merch_pendant.jpg",
    url: `${SITE.shopifyStore}/collections/jewelry-starlight-pendants`,
  },
  {
    title: "The Two Trees — Panoramic Desk Mat",
    price: "$29",
    category: "Mugs, Desk Mats & Fine Art",
    image: "/images/merch_deskmat.jpg",
    url: `${SITE.shopifyStore}/collections/mugs-desk-mats-fine-art`,
  },
  {
    title: "The Two Trees — 15oz Collector's Mug",
    price: "$19",
    category: "Mugs, Desk Mats & Fine Art",
    image: "/images/merch_mug.jpg",
    url: `${SITE.shopifyStore}/collections/mugs-desk-mats-fine-art`,
  },
];
