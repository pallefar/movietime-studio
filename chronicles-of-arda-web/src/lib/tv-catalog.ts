import { EPISODES, FEATURED_SPECIALS, SLEEP_MARATHON } from "@/lib/content";

export type TvVideoCategory = "Saga" | "Nocturne" | "Special";

export interface TvVideoItem {
  id: string;
  youtubeId: string;
  badge: string;
  title: string;
  subtitle: string;
  duration: string;
  thumb: string;
  summary: string;
  category: TvVideoCategory;
  languages?: number;
}

export interface TvGalleryPlate {
  id: string;
  image: string;
  era: string;
  title: string;
  caption: string;
}

export const TV_PLAYLIST: TvVideoItem[] = [
  ...EPISODES.map((ep) => ({
    id: ep.id,
    youtubeId: ep.youtubeId,
    badge: ep.part,
    title: ep.title,
    subtitle: ep.subtitle,
    duration: ep.duration,
    thumb: ep.thumb,
    summary: ep.summary,
    category: "Saga" as const,
    languages: ep.languages,
  })),
  {
    id: "sleep-marathon",
    youtubeId: SLEEP_MARATHON.youtubeId,
    badge: "NOCTURNE · 3H",
    title: SLEEP_MARATHON.title,
    subtitle: SLEEP_MARATHON.subtitle,
    duration: SLEEP_MARATHON.duration,
    thumb: SLEEP_MARATHON.thumb,
    summary:
      "Drift into the Elder Days with nearly three continuous hours of Parts I & II narrated over soft Valinor rain.",
    category: "Nocturne",
  },
  ...FEATURED_SPECIALS.map((sp, idx) => ({
    id: `special-${idx + 1}`,
    youtubeId: sp.youtubeId,
    badge: sp.tag,
    title: sp.title,
    subtitle: sp.subtitle,
    duration: "Special",
    thumb: sp.thumb,
    summary: sp.subtitle,
    category: "Special" as const,
  })),
];

export const TV_GALLERY_PLATES: TvGalleryPlate[] = [
  {
    id: "timeless-halls",
    image: "/images/plates/timeless_halls.jpg",
    era: "Before Time · Ainulindalë",
    title: "The Timeless Halls of Ilúvatar",
    caption:
      "Before the Sun or Moon, the universe was sung into flame from the Great Music of the Ainur.",
  },
  {
    id: "valinor",
    image: "/images/plates/valinor.jpg",
    era: "Years of the Trees",
    title: "The Two Trees of Valinor",
    caption:
      "Telperion of silver dew and Laurelin of golden light illumined the Undying Lands across the Western Sea.",
  },
  {
    id: "tirion",
    image: "/images/plates/tirion.jpg",
    era: "Years of the Trees",
    title: "Tirion upon Túna",
    caption:
      "The white city of the Noldor crowned the green hill of Túna beneath the starlit pass of Calacirya.",
  },
  {
    id: "silmarils",
    image: "/images/plates/silmarils.jpg",
    era: "Years of the Trees",
    title: "The Three Silmarils of Fëanor",
    caption:
      "Three imperishable jewels of silima crystal holding the blended light of Valinor before its darkening.",
  },
  {
    id: "helcaraxe",
    image: "/images/plates/helcaraxe.jpg",
    era: "First Age · The Exile",
    title: "Crossing the Helcaraxë",
    caption:
      "Through mist and grinding ice Fingolfin led the forsaken host of the Noldor toward Middle-earth.",
  },
  {
    id: "doriath",
    image: "/images/plates/doriath.jpg",
    era: "First Age · Beleriand",
    title: "The Girdle of Doriath",
    caption:
      "Beneath the beechwoods of Region and the vaulted halls of Menegroth, Thingol and Melian kept the hidden realm.",
  },
  {
    id: "angband",
    image: "/images/plates/angband.jpg",
    era: "First Age · The North",
    title: "Thangorodrim & The Gates of Angband",
    caption:
      "Beneath triple volcanic peaks forged in ash and iron, Morgoth brooded over the Siege of Beleriand.",
  },
  {
    id: "gondolin",
    image: "/images/plates/gondolin.jpg",
    era: "First Age · Hidden Kingdom",
    title: "The White City of Gondolin",
    caption:
      "Ringed by the Encircling Mountains and guarded by the Eagles of Thorondor, Turgon raised a memory of Tirion.",
  },
  {
    id: "nargothrond",
    image: "/images/plates/nargothrond.jpg",
    era: "First Age · River Narog",
    title: "The Halls of Nargothrond",
    caption:
      "Delved deep beside the roaring Narog by Finrod Felagund and the Dwarves of the Blue Mountains.",
  },
  {
    id: "iron-crown",
    image: "/images/plates/iron_crown.jpg",
    era: "First Age · The Dark Lord",
    title: "The Iron Crown of Morgoth",
    caption:
      "Heavy with the stolen light of the three Silmarils, the crown burned even the brows of the First Dark Lord.",
  },
  {
    id: "ringil",
    image: "/images/plates/ringil.jpg",
    era: "First Age · Dagor Bragollach",
    title: "Fingolfin Before the Iron Gates",
    caption:
      "With sword Ringil glittering like ice, the High King of the Noldor challenged Morgoth in single combat.",
  },
  {
    id: "vingilot",
    image: "/images/plates/vingilot.jpg",
    era: "End of the First Age",
    title: "Vingilot · Ship of the Morning Star",
    caption:
      "Hallowed to sail the oceans of heaven, Eärendil bears the last visible Silmaril as a star of hope.",
  },
  {
    id: "numenor",
    image: "/images/plates/numenor.jpg",
    era: "Second Age · Star-Isle",
    title: "The Isle of Númenor",
    caption:
      "Raised from the Great Sea as a gift to the Edain, gleaming beneath the mountain spire of Meneltarma.",
  },
];

export function findTvVideoById(idOrYoutube?: string | null): TvVideoItem {
  if (!idOrYoutube) return TV_PLAYLIST[0];
  const lower = idOrYoutube.toLowerCase();
  return (
    TV_PLAYLIST.find(
      (item) =>
        item.youtubeId.toLowerCase() === lower || item.id.toLowerCase() === lower
    ) ?? TV_PLAYLIST[0]
  );
}
