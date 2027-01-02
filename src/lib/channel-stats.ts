/** Numbers about a channel's short videos. Nothing here asks an AI model, and nothing here touches files. */
export interface ChannelVideo {
  id: string;
  title: string;
  url: string | null;
  published: string | null;
  seconds: number | null;
  /** From the platform's own picture size. Null when it is not known. */
  vertical: boolean | null;
  views: number;
  likes: number | null;
  comments: number | null;
}

export interface RatedVideo extends ChannelVideo {
  /** Views compared with this channel's other short videos from around the same date. 1 is usual. */
  times: number;
}

export interface Trait {
  label: string;
  group: "Length" | "Title" | "Day";
  count: number;
  /** The middle video with this trait, compared with what is usual. */
  times: number;
  /** The same for the videos without it. */
  others: number;
}

/** Shorts can be up to 3 minutes, and Reels are usually not longer either. */
export const SHORT_SECONDS = 180;
/** A video needs a few days before its views say much. */
export const MIN_DAYS = 3;
export const MIN_GROUP = 5;
export const BREAKOUT = 3;
const NEIGHBOURS = 20;
const DAY = 86_400_000;

export const isShort = (v: ChannelVideo) => v.vertical !== false && (v.seconds === null || v.seconds <= SHORT_SECONDS);

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * A channel grows and old videos have had longer to collect views, so each video is compared with the ones
 * published closest to it. Empty when there are too few to compare.
 */
export function rate(videos: ChannelVideo[], now = Date.now()): RatedVideo[] {
  const old = videos
    .map((v) => ({ v, at: v.published ? Date.parse(v.published) : 0 }))
    .filter(({ v, at }) => isShort(v) && now - at >= MIN_DAYS * DAY)
    .sort((a, b) => a.at - b.at);
  if (old.length < MIN_GROUP * 2) return [];
  return old
    .map(({ v, at }, i) => {
      const near: number[] = [];
      for (let before = i - 1, after = i + 1; near.length < NEIGHBOURS && (before >= 0 || after < old.length); ) {
        const earlier = after >= old.length || (before >= 0 && at - old[before].at <= old[after].at - at);
        near.push(old[earlier ? before-- : after++].v.views);
      }
      return { ...v, times: v.views / Math.max(1, median(near)) };
    })
    .sort((a, b) => b.times - a.times);
}

const words = (title: string) => title.replace(/#\S+/g, "").trim().split(/\s+/).filter(Boolean);
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const TRAITS: Array<{ label: string; group: Trait["group"]; known?: (v: ChannelVideo) => boolean; has: (v: ChannelVideo) => boolean }> = [
  ...(
    [
      ["Up to 15 seconds", 0, 15],
      ["16 to 30 seconds", 15, 30],
      ["31 to 60 seconds", 30, 60],
      ["1 to 2 minutes", 60, 120],
      ["2 to 3 minutes", 120, SHORT_SECONDS],
    ] as const
  ).map(([label, from, to]) => ({
    label,
    group: "Length" as const,
    known: (v: ChannelVideo) => v.seconds !== null,
    has: (v: ChannelVideo) => v.seconds! > from && v.seconds! <= to,
  })),
  { label: "Asks a question", group: "Title", has: (v) => v.title.includes("?") },
  { label: "Has a number", group: "Title", has: (v) => /\d/.test(v.title.replace(/#\S+/g, "")) },
  { label: "Speaks to you (you, your, POV)", group: "Title", has: (v) => /\b(you|your|you're|pov)\b/i.test(v.title) },
  { label: "Five words or fewer", group: "Title", has: (v) => words(v.title).length <= 5 },
  { label: "Uses hashtags", group: "Title", has: (v) => /#\w/.test(v.title) },
  ...DAYS.map((label, i) => ({
    label: `Published on ${label}`,
    group: "Day" as const,
    known: (v: ChannelVideo) => v.published !== null,
    has: (v: ChannelVideo) => new Date(v.published!).getUTCDay() === i,
  })),
];

/** What goes together with more or fewer views. Groups under five videos are left out. */
export function traits(videos: RatedVideo[]): Trait[] {
  return TRAITS.flatMap(({ label, group, known, has }) => {
    const all = known ? videos.filter(known) : videos;
    const having = all.filter(has);
    const rest = all.filter((v) => !has(v));
    if (having.length < MIN_GROUP || rest.length < MIN_GROUP) return [];
    return [{ label, group, count: having.length, times: median(having.map((v) => v.times)), others: median(rest.map((v) => v.times)) }];
  });
}

// --- Files exported from YouTube Studio, Meta Business Suite or TikTok Studio --------------------

function rows(text: string): string[][] {
  const head = text.slice(0, text.search(/\r?\n|$/));
  const mark = [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const out: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const end = () => {
    out[out.length - 1].push(cell.trim());
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') cell += text[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === mark) end();
    else if (c === "\n") {
      end();
      out.push([]);
    } else if (c !== "\r") cell += c;
  }
  end();
  return out.filter((r) => r.some(Boolean));
}

const number = (raw: string | undefined) => {
  const clean = (raw ?? "").replace(/[\s,]/g, "");
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
};

const seconds = (raw: string | undefined) => {
  const parts = (raw ?? "").split(":");
  if (parts.length > 1 && parts.every((p) => /^\d+(\.\d+)?$/.test(p))) return parts.reduce((sum, p) => sum * 60 + Number(p), 0);
  return number(raw);
};

const COLUMNS = {
  title: [/^(video )?title$/, /^(video )?(caption|description)$/, /title|caption|description/],
  url: [/^(permalink|video link|link|url)$/, /permalink|link|url/],
  published: [/^(video )?(publish|post(ed)?) ?(time|date)$/, /publish|posted|post time/, /^date$/],
  seconds: [/^duration/, /^(video )?length/],
  views: [/^(total |video )?views$/, /^(total )?(plays|video plays)$/],
  likes: [/^(total )?likes$/, /^likes and reactions$|^reactions$/],
  comments: [/^(total )?comments$/],
  kind: [/^(post|media|content) ?type$/],
  id: [/^(content|post id|video id|id)$/],
};

export class ChannelFileError extends Error {}

/** Reads the list of videos from an export. Columns are found by name, so the platforms' own files work as they are. */
export function readExport(text: string): ChannelVideo[] {
  const [head, ...body] = rows(text.replace(/^\uFEFF/, ""));
  const names = (head ?? []).map((h) => h.toLowerCase());
  const at = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, tests]) => [key, tests.map((t) => names.findIndex((n) => t.test(n))).find((i) => i >= 0) ?? -1])
  ) as Record<keyof typeof COLUMNS, number>;
  if (at.views < 0 || at.title < 0) {
    throw new ChannelFileError(`The file needs a column with titles or captions, and one called Views. Found: ${(head ?? []).slice(0, 12).join(", ") || "nothing"}`);
  }
  const videos = body.flatMap((r, i): ChannelVideo[] => {
    const views = number(r[at.views]);
    const title = r[at.title] ?? "";
    const time = Date.parse(r[at.published] ?? "");
    const kind = at.kind >= 0 ? r[at.kind] : "";
    // A total row has no title, and photo posts are not videos.
    if (views === null || (!title && Number.isNaN(time)) || /^total$/i.test(r[0]) || /photo|image|carousel|story/i.test(kind)) return [];
    const link = r[at.url] ?? "";
    return [
      {
        id: r[at.id] || `row-${i + 1}`,
        title: title.replace(/\s+/g, " ").slice(0, 300),
        url: /^https:\/\//.test(link) ? link : null,
        published: Number.isNaN(time) ? null : new Date(time).toISOString(),
        seconds: seconds(r[at.seconds]),
        vertical: null,
        views,
        likes: number(r[at.likes]),
        comments: number(r[at.comments]),
      },
    ];
  });
  if (videos.length === 0) throw new ChannelFileError("No videos with views were found in the file");
  return videos.slice(0, 2000);
}
