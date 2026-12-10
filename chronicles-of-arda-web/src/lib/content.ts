export const SITE = {
  name: "Chronicles of Arda",
  tagline: "The Silmarillion Illustrated — Cinema Lore Series, Wiki & Inner Circle",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://chroniclesofarda.com",
  youtubeChannel: "https://www.youtube.com/@ChroniclesOfArdaTV",
  youtubeSubscribe: "https://www.youtube.com/@ChroniclesOfArdaTV?sub_confirmation=1",
  shopifyStore: "https://4hvdmj-rr.myshopify.com",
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
