/**
 * MovieTime Studio — YouTube Channel Style Analyzer & New Channel Blueprint Modeler
 * Zero-dependency Web Fetch implementation (runs identically on Cloudflare Workers & Node.js 22).
 *
 * Given ANY public YouTube channel (@handle, URL, channel ID, or video URL), it:
 *   1. Resolves channel metadata (ID, title, handle, avatar, description, subscriber text).
 *   2. Fetches recent & top-performing videos via YouTube RSS + ytInitialData parsing.
 *   3. Models title patterns, hook formulas, Shorts vs. Long-Form ratio, upload cadence,
 *      visual style bible (image/video prompt DNA), narration tone, thumbnail rules,
 *      and 5 original launch video blueprints adapted to the user's new channel topic.
 */

export interface AnalyzedVideo {
  videoId: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  publishedAt: string;
  views: number;
  durationText: string;
  isShort: boolean;
  descriptionSnippet: string;
}

export interface ChannelStyleBlueprint {
  suggestedName: string;
  suggestedSlug: string;
  suggestedNiche: string;
  suggestedTagline: string;
  accentColor: string;
  visualBible: string;
  narrationTone: string;
  recommendedWorkflow: string;
  thumbnailPlaybook: string[];
  pacingStructure: Array<{ segment: string; window: string; tactic: string }>;
  hookTemplates: string[];
  launchVideoIdeas: Array<{ title: string; format: string; hook: string; visualDirection: string }>;
  footerTemplate: string;
}

export interface ChannelAnalysisResult {
  ok: true;
  analyzedAt: string;
  sourceInput: string;
  channel: {
    channelId: string;
    title: string;
    handle: string;
    url: string;
    avatarUrl: string;
    subscriberText: string;
    description: string;
  };
  metrics: {
    videoCountAnalyzed: number;
    medianViews: number;
    avgViews: number;
    topViews: number;
    shortsRatioPct: number;
    uploadsPerWeek: number;
    avgTitleLength: number;
    avgTitleWords: number;
    questionTitlePct: number;
    colonTitlePct: number;
    numberTitlePct: number;
    capsEmphasisPct: number;
    preferredDays: string[];
    topKeywords: string[];
    dominantArchetypes: string[];
  };
  videos: AnalyzedVideo[];
  topOutliers: AnalyzedVideo[];
  blueprint: ChannelStyleBlueprint;
  aiEnhanced: boolean;
}

const YT_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
  Cookie: "CONSENT=YES+cb.20230531-04-p0.en+FX+908; SOCS=CAI",
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "into", "about", "what", "when", "where",
  "will", "have", "been", "were", "they", "their", "them", "than", "then", "there", "these", "those",
  "more", "most", "very", "just", "only", "also", "over", "under", "after", "before", "between", "through",
  "youtube", "video", "videos", "watch", "official", "full", "episode", "part", "shorts", "short", "2024", "2025", "2026",
]);

function decodeXml(s: string): string {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/");
}

function normalizeChannelUrl(rawInput: string): { fetchUrl: string; directChannelId: string | null } {
  const s = rawInput.trim();
  if (!s) throw new Error("Please enter a YouTube channel URL, @handle, or channel ID.");
  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(s)) {
    return { fetchUrl: `https://www.youtube.com/channel/${s}/videos`, directChannelId: s };
  }
  if (s.startsWith("@")) {
    return { fetchUrl: `https://www.youtube.com/${s}/videos`, directChannelId: null };
  }
  let urlStr = s;
  if (!/^https?:\/\//i.test(urlStr)) {
    if (urlStr.includes("youtube.com") || urlStr.includes("youtu.be")) {
      urlStr = `https://${urlStr}`;
    } else {
      const cleanHandle = urlStr.replace(/^@+/, "").replace(/\s+/g, "");
      return { fetchUrl: `https://www.youtube.com/@${cleanHandle}/videos`, directChannelId: null };
    }
  }
  const u = new URL(urlStr);
  const chMatch = u.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{20,})/);
  if (chMatch) {
    return { fetchUrl: `https://www.youtube.com/channel/${chMatch[1]}/videos`, directChannelId: chMatch[1] };
  }
  if (u.pathname.startsWith("/@")) {
    const handleSeg = u.pathname.split("/")[1];
    return { fetchUrl: `https://www.youtube.com/${handleSeg}/videos`, directChannelId: null };
  }
  return { fetchUrl: u.toString(), directChannelId: null };
}

function extractMeta(html: string, attrName: string, attrVal: string): string {
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, "i");
  const m1 = html.match(re1);
  if (m1?.[1]) return decodeXml(m1[1]);
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, "i");
  const m2 = html.match(re2);
  return m2?.[1] ? decodeXml(m2[1]) : "";
}

function parseCompactNumber(txt: string): number {
  const clean = String(txt || "").replace(/,/g, "").trim();
  const m = clean.match(/(\d+(?:\.\d+)?)\s*([KMB])?/i);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  const suf = (m[2] || "").toUpperCase();
  if (suf === "B") return Math.round(num * 1_000_000_000);
  if (suf === "M") return Math.round(num * 1_000_000);
  if (suf === "K") return Math.round(num * 1_000);
  return Math.round(num);
}

function parseRssVideos(xml: string): { channelTitle: string; videos: AnalyzedVideo[] } {
  const chTitleMatch = xml.match(/<author>\s*<name>([^<]+)<\/name>/i) || xml.match(/<title>([^<]+)<\/title>/i);
  const channelTitle = chTitleMatch ? decodeXml(chTitleMatch[1]) : "";
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
  const videos: AnalyzedVideo[] = [];

  for (const entry of entries.slice(0, 20)) {
    const vid = (entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1] || "").trim();
    if (!vid) continue;
    const title = decodeXml((entry.match(/<title>([^<]*)<\/title>/i)?.[1] || "").trim());
    const publishedAt = (entry.match(/<published>([^<]+)<\/published>/i)?.[1] || "").trim();
    const desc = decodeXml((entry.match(/<media:description>([\s\S]*?)<\/media:description>/i)?.[1] || "").trim());
    const viewsStr = entry.match(/<media:statistics[^>]+views=["'](\d+)["']/i)?.[1] || "0";
    const views = Number(viewsStr) || 0;
    const isShort = /#shorts\b/i.test(title) || /#shorts\b/i.test(desc.slice(0, 300));
    videos.push({
      videoId: vid,
      title,
      url: isShort ? `https://youtube.com/shorts/${vid}` : `https://youtu.be/${vid}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      publishedAt,
      views,
      durationText: isShort ? "Short" : "",
      isShort,
      descriptionSnippet: desc.replace(/\s+/g, " ").slice(0, 220),
    });
  }
  return { channelTitle, videos };
}

function extractHtmlVideos(html: string): Map<string, { views: number; durationText: string; title: string; isShort: boolean }> {
  const out = new Map<string, { views: number; durationText: string; title: string; isShort: boolean }>();
  // Lightweight regex extraction from ytInitialData videoRenderer / reelItemRenderer JSON blocks
  const re = /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,2400}?"title":\{"runs":\[\{"text":"((?:\\.|[^"\\])+)"\}\][\s\S]{0,1600}?"lengthText":\{[^}]*"simpleText":"([^"]+)"\}[\s\S]{0,800}?"viewCountText":\{"simpleText":"([^"]+)"\}/g;
  let m: RegExpExecArray | null;
  let count = 0;
  while ((m = re.exec(html)) !== null && count < 30) {
    count++;
    const vid = m[1];
    let title = m[2];
    try { title = JSON.parse(`"${m[2]}"`); } catch {}
    const durationText = m[3] || "";
    const views = parseCompactNumber(m[4] || "0");
    const parts = durationText.split(":").map((x) => Number(x));
    const totalSec = parts.length === 2 ? parts[0] * 60 + parts[1] : parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : 0;
    const isShort = totalSec > 0 && totalSec <= 62;
    out.set(vid, { views, durationText, title, isShort });
  }
  return out;
}

function classifyArchetypes(titles: string[], description: string): string[] {
  const joined = (titles.join(" ") + " " + description).toLowerCase();
  const scores: Array<[string, number]> = [
    ["Mythic / Lore Storytelling", (joined.match(/\b(lore|history|myth|legend|age|king|empire|war|chronicle|ancient|story|untold|fall of|rise of)\b/g) || []).length],
    ["Deep-Dive Documentary / Explainer", (joined.match(/\b(why|how|explained|truth|secret|actually|science|works|deep dive|mystery|real reason|inside)\b/g) || []).length],
    ["Curiosity-Gap & Challenge / High-Retention", (joined.match(/\b(i tried|days|hours|\$\d|vs\.?|impossible|survived|world's|biggest|extreme|secret)\b/g) || []).length],
    ["Visual Essay & Cinema Breakdown", (joined.match(/\b(cinema|film|movie|scene|director|ending|masterpiece|character|analysis|breakdown|visual)\b/g) || []).length],
    ["Listicle / Ranking & Guide", (joined.match(/\b(\d+\s+(things|ways|reasons|facts|secrets|best|worst)|ranked|every|tier list|guide)\b/g) || []).length],
    ["News / Commentary & Culture", (joined.match(/\b(breaking|react|drama|update|debate|opinion|future|ai|tech|review)\b/g) || []).length],
  ];
  const ranked = scores.filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return ranked.length ? ranked.slice(0, 3) : ["Cinematic Storytelling & Explainer"];
}

function inferStyleProfile(archetypes: string[], nicheText: string, refChannelTitle: string, targetName: string, targetTopic: string) {
  const primary = archetypes[0] || "Cinematic Storytelling & Explainer";
  const topicLabel = targetTopic.trim() || nicheText.trim() || `${refChannelTitle}-Inspired Media`;
  const brandName = targetName.trim() || (targetTopic.trim() ? `${targetTopic.trim()} Chronicles` : `${refChannelTitle} Studio`);
  const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 48) || "new_channel";

  let accentColor = "#E2BE78";
  let visualBible =
    `Painterly 65mm anamorphic cinema inspired by ${refChannelTitle}'s visual cadence, adapted for ${topicLabel}: ` +
    "dramatic chiaroscuro rim lighting, rich atmospheric depth, expressive framing, crisp micro-textures, zero text, zero watermarks.";
  let narrationTone =
    `Authoritative, hypnotic storytelling modeled on ${refChannelTitle}'s pacing — crisp opening hook in under 5 seconds, deliberate dramatic pauses, escalating tension.`;
  let recommendedWorkflow = "FLUX.1-dev (1280×720) + MiniMax-H3 Q4_K Hero Clips + Z-Image-Turbo / LTX-2.3 B-Roll";
  let thumbnailPlaybook = [
    "Single unmistakable focal subject occupying 45–60% of the frame with high figure-ground contrast",
    "Maximum 2–4 bold words (or zero text if purely cinematic) that create a curiosity gap instead of repeating the title",
    "Warm-vs-cool complementary color split (e.g., amber firelight against deep slate/teal shadow)",
    "Expressive gaze, dramatic scale contrast, or mysterious artifact placed on the rule-of-thirds intersection",
  ];

  if (primary.includes("Deep-Dive Documentary")) {
    accentColor = "#38BDF8";
    visualBible =
      `High-craft cinematic documentary illustration for ${topicLabel} modeled on ${refChannelTitle}'s clarity: ` +
      "editorial dark-studio lighting, architectural scale diagrams, tactile photorealistic textures, clean visual hierarchy, zero text overlays, zero watermarks.";
    narrationTone =
      `Curious, razor-sharp investigative narrator modeled on ${refChannelTitle} — opens with a counter-intuitive paradox, builds proof beat by beat, lands with a memorable reveal.`;
    recommendedWorkflow = "FLUX.1-dev (1280×720) Explainer Plates + MiniMax-H3 Q4_K (832×480) Hero Motion";
    thumbnailPlaybook = [
      "Visual paradox or before/after comparison split clearly across left and right thirds",
      "1 crisp visual focal cue (glowing arrow, highlighted detail, or dramatic object isolation)",
      "2–3 punchy words max in high-contrast sans-serif — never clutter the corners",
      "Clean, dark moody backdrop so the primary object pops instantly on mobile feeds",
    ];
  } else if (primary.includes("Challenge") || primary.includes("High-Retention")) {
    accentColor = "#F97316";
    visualBible =
      `Hyper-vivid, dynamic wide-angle cinema for ${topicLabel} modeled on ${refChannelTitle}'s energy: ` +
      "punchy high-saturation color grading, bold foreground-background depth, crisp rim lighting, expressive action framing, zero text, zero watermarks.";
    narrationTone =
      `High-momentum, stakes-first pacing modeled on ${refChannelTitle} — immediate visual payoff in second 1, escalating chapters every 60–90 seconds, zero dead air.`;
    recommendedWorkflow = "Z-Image-Turbo (1024×576) Fast Beat Plates + LTX-2.3 Anti-Morphing (896×512) Motion";
  } else if (primary.includes("Visual Essay")) {
    accentColor = "#C084FC";
    visualBible =
      `Prestige film-essay cinematography for ${topicLabel} modeled on ${refChannelTitle}: ` +
      "35mm film grain, deliberate symmetrical framing, moody chiaroscuro lighting, rich color-script palettes, zero text, zero watermarks.";
    narrationTone =
      `Reflective, incisive essayist voice modeled on ${refChannelTitle} — balances emotional resonance with analytical insight and rhythmic musical swells.`;
  }

  return {
    brandName,
    slug,
    topicLabel,
    accentColor,
    visualBible,
    narrationTone,
    recommendedWorkflow,
    thumbnailPlaybook,
  };
}

function buildHookTemplates(topTitles: string[], topicLabel: string): string[] {
  const templates: string[] = [];
  const joined = topTitles.join(" | ");
  if (/\?/.test(joined)) {
    templates.push(`Why [Iconic Subject in ${topicLabel}] Actually Changed Everything?`);
  }
  if (/:/.test(joined)) {
    templates.push(`[Flagship Event in ${topicLabel}]: The Untold True Story`);
  }
  if (/\b(every|all|\d+)\b/i.test(joined)) {
    templates.push(`Every Hidden [Detail/Faction] in ${topicLabel}, Explained in 18 Minutes`);
  }
  templates.push(`The Real Reason [Major Turning Point in ${topicLabel}] Was Doomed From Day One`);
  templates.push(`Inside the Most Dangerous [Place/Era] of ${topicLabel} (Full Illustrated Breakdown)`);
  templates.push(`What Nobody Tells You About [Core Mystery of ${topicLabel}]`);
  return templates.slice(0, 5);
}

function buildLaunchIdeas(topicLabel: string, refTitle: string, hookTemplates: string[], shortsRatioPct: number) {
  const ideas = [
    {
      title: hookTemplates[0] || `The Untold Origin of ${topicLabel}`,
      format: "18–22 Min Flagship Explainer (16:9)",
      hook: `Open cold on the single most dramatic consequence in ${topicLabel}, freeze on the stakes within 4 seconds, then rewind to show how it began.`,
      visualDirection: `Hero establishing wide shot + 24 animated keyframe beats using ${refTitle}-inspired escalating reveal pacing.`,
    },
    {
      title: hookTemplates[1] || `${topicLabel}: The Secret Turning Point Nobody Saw Coming`,
      format: "15–20 Min Deep-Dive Documentary (16:9)",
      hook: "Challenge the #1 misconception viewers hold in the first sentence, then promise 3 visual proofs.",
      visualDirection: "Contrast-rich close-up portraits alternating with atmospheric establishing vistas every 4 seconds.",
    },
    {
      title: hookTemplates[2] || `Every Major Power in ${topicLabel}, Ranked & Explained`,
      format: "20+ Min Pillar Guide (16:9)",
      hook: "Show the weakest vs. strongest side by side in the first 3 seconds to trigger instant debate in the comments.",
      visualDirection: "Consistent character/subject showcase framing with escalating scale and lighting intensity.",
    },
    {
      title: `The 45-Second Mystery of ${topicLabel} Most Fans Miss #Shorts`,
      format: shortsRatioPct >= 25 ? "Core High-Frequency Short (9:16)" : "Discovery Funnel Short (9:16)",
      hook: "Start mid-action with a bold visual contrast and a 1-sentence question that loops seamlessly back to the opening frame.",
      visualDirection: "Vertical 9:16 crop centered on expressive eyes/artifact with fast 2.5s visual cuts and pinned link to the flagship explainer.",
    },
    {
      title: `Why ${topicLabel}'s Greatest Hero Made an Impossible Choice`,
      format: "12–16 Min Character Study (16:9)",
      hook: "Lead with the human dilemma rather than chronology so even brand-new viewers immediately care.",
      visualDirection: "Intimate chiaroscuro character evolution portraits paired with slow drifting environmental motion.",
    },
  ];
  return ideas;
}

export async function analyzeYoutubeChannel(
  rawInput: string,
  options?: {
    targetChannelName?: string;
    targetTopic?: string;
    aiConfig?: { provider?: string; model?: string; baseUrl?: string; apiKey?: string } | null;
  }
): Promise<ChannelAnalysisResult> {
  const { fetchUrl, directChannelId } = normalizeChannelUrl(rawInput);

  // 1. Fetch channel (or video) page to resolve channelId + rich metadata + ytInitialData videos
  let html = "";
  try {
    const pageResp = await fetch(fetchUrl, { headers: YT_HEADERS, redirect: "follow" });
    if (pageResp.ok) {
      html = await pageResp.text();
    }
  } catch {}

  let channelId = directChannelId || "";
  if (!channelId && html) {
    const idPatterns = [
      /"externalId":"(UC[a-zA-Z0-9_-]{20,})"/,
      /"channelId":"(UC[a-zA-Z0-9_-]{20,})"/,
      /itemprop="identifier"\s+content="(UC[a-zA-Z0-9_-]{20,})"/,
      /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,})/,
      /"browseId":"(UC[a-zA-Z0-9_-]{20,})"/,
    ];
    for (const pat of idPatterns) {
      const m = html.match(pat);
      if (m?.[1]) {
        channelId = m[1];
        break;
      }
    }
  }

  if (!channelId) {
    throw new Error(
      `Could not resolve a public YouTube Channel ID from "${rawInput}". Try pasting a full channel URL (e.g. https://www.youtube.com/@Handle or https://www.youtube.com/channel/UC...).`
    );
  }

  // If the input was a video URL, fetch the channel's /videos page too for channel metadata
  if (fetchUrl.includes("watch?v=") || fetchUrl.includes("youtu.be/") || fetchUrl.includes("/shorts/")) {
    try {
      const chResp = await fetch(`https://www.youtube.com/channel/${channelId}/videos`, { headers: YT_HEADERS, redirect: "follow" });
      if (chResp.ok) html = await chResp.text();
    } catch {}
  }

  // 2. Fetch official public YouTube RSS feed (structured XML with exact timestamps, views & descriptions!)
  let rssTitle = "";
  let rssVideos: AnalyzedVideo[] = [];
  try {
    const rssResp = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, {
      headers: { "User-Agent": YT_HEADERS["User-Agent"] },
    });
    if (rssResp.ok) {
      const xml = await rssResp.text();
      const parsed = parseRssVideos(xml);
      rssTitle = parsed.channelTitle;
      rssVideos = parsed.videos;
    }
  } catch {}

  const htmlVideoMap = html ? extractHtmlVideos(html) : new Map();

  // Merge RSS + HTML video metadata
  const mergedMap = new Map<string, AnalyzedVideo>();
  for (const rv of rssVideos) {
    const hv = htmlVideoMap.get(rv.videoId);
    mergedMap.set(rv.videoId, {
      ...rv,
      views: Math.max(rv.views, hv?.views || 0),
      durationText: hv?.durationText || rv.durationText || (rv.isShort ? "Short" : "Long-Form"),
      isShort: hv ? hv.isShort : rv.isShort,
    });
  }
  for (const [vid, hv] of htmlVideoMap.entries()) {
    if (!mergedMap.has(vid)) {
      mergedMap.set(vid, {
        videoId: vid,
        title: hv.title,
        url: hv.isShort ? `https://youtube.com/shorts/${vid}` : `https://youtu.be/${vid}`,
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        publishedAt: "",
        views: hv.views,
        durationText: hv.durationText || (hv.isShort ? "Short" : "Long-Form"),
        isShort: hv.isShort,
        descriptionSnippet: "",
      });
    }
  }
  const videos = Array.from(mergedMap.values()).slice(0, 20);

  const metaTitle =
    extractMeta(html, "property", "og:title") ||
    extractMeta(html, "name", "title") ||
    rssTitle ||
    channelId;
  const channelTitle = metaTitle.replace(/\s*-\s*YouTube$/i, "").trim();
  const description = (
    extractMeta(html, "property", "og:description") ||
    extractMeta(html, "name", "description") ||
    ""
  ).trim();
  const avatarUrl = extractMeta(html, "property", "og:image") || "";
  const handleMatch =
    html.match(/"vanityChannelUrl":"https?:\/\/www\.youtube\.com\/(@[^"]+)"/) ||
    html.match(/youtube\.com\/(@[a-zA-Z0-9_.-]+)/);
  const handle = handleMatch?.[1] || (rawInput.trim().startsWith("@") ? rawInput.trim() : "");
  const subMatch =
    html.match(/"subscriberCountText":\{"(?:accessibility":\{[^}]*\},")?simpleText":"([^"]+)"\}/) ||
    html.match(/"content":"(\d+(?:\.\d+)?[KMB]?\s+subscribers)"/i);
  const subscriberText = subMatch?.[1] || "Public Channel";

  // 3. Quantitative Style Pattern Extraction
  const viewNums = videos.map((v) => v.views).filter((n) => n > 0).sort((a, b) => a - b);
  const medianViews = viewNums.length ? viewNums[Math.floor(viewNums.length / 2)] : 0;
  const avgViews = viewNums.length ? Math.round(viewNums.reduce((a, b) => a + b, 0) / viewNums.length) : 0;
  const topViews = viewNums.length ? viewNums[viewNums.length - 1] : 0;
  const shortsCount = videos.filter((v) => v.isShort).length;
  const shortsRatioPct = videos.length ? Math.round((shortsCount / videos.length) * 100) : 0;

  const titles = videos.map((v) => v.title).filter(Boolean);
  const avgTitleLength = titles.length ? Math.round(titles.reduce((a, t) => a + t.length, 0) / titles.length) : 0;
  const avgTitleWords = titles.length
    ? Number((titles.reduce((a, t) => a + t.split(/\s+/).filter(Boolean).length, 0) / titles.length).toFixed(1))
    : 0;
  const pct = (fn: (t: string) => boolean) => (titles.length ? Math.round((titles.filter(fn).length / titles.length) * 100) : 0);
  const questionTitlePct = pct((t) => /\?/.test(t));
  const colonTitlePct = pct((t) => /[:|—-]/.test(t));
  const numberTitlePct = pct((t) => /\b\d+\b/.test(t));
  const capsEmphasisPct = pct((t) => /\b[A-Z]{3,}\b/.test(t));

  // Upload cadence & preferred days from RSS timestamps
  const dates = videos
    .map((v) => (v.publishedAt ? Date.parse(v.publishedAt) : NaN))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => b - a);
  let uploadsPerWeek = 0;
  if (dates.length >= 2) {
    const spanWeeks = Math.max(0.5, (dates[0] - dates[dates.length - 1]) / (7 * 24 * 3600 * 1000));
    uploadsPerWeek = Number(((dates.length - 1) / spanWeeks).toFixed(1));
  }
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayCounts = new Map<string, number>();
  for (const ms of dates) {
    const dn = dayNames[new Date(ms).getUTCDay()];
    dayCounts.set(dn, (dayCounts.get(dn) || 0) + 1);
  }
  const preferredDays = Array.from(dayCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([d]) => d);

  // Recurring keywords across titles
  const wordFreq = new Map<string, number>();
  for (const t of titles) {
    const words = t.toLowerCase().replace(/[^a-z0-9'\s-]/g, " ").split(/\s+/);
    for (const w of words) {
      if (w.length < 4 || STOP_WORDS.has(w)) continue;
      wordFreq.set(w, (wordFreq.get(w) || 0) + 1);
    }
  }
  const topKeywords = Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  const topOutliers = [...videos].sort((a, b) => b.views - a.views).slice(0, 5);
  const dominantArchetypes = classifyArchetypes(titles, description);

  const targetName = options?.targetChannelName || "";
  const targetTopic = options?.targetTopic || "";
  const profile = inferStyleProfile(dominantArchetypes, topKeywords.slice(0, 4).join(", "), channelTitle, targetName, targetTopic);
  const hookTemplates = buildHookTemplates(topOutliers.map((v) => v.title), profile.topicLabel);
  const launchVideoIdeas = buildLaunchIdeas(profile.topicLabel, channelTitle, hookTemplates, shortsRatioPct);

  let blueprint: ChannelStyleBlueprint = {
    suggestedName: profile.brandName,
    suggestedSlug: profile.slug,
    suggestedNiche: targetTopic.trim() || `${dominantArchetypes[0]} (${topKeywords.slice(0, 3).join(", ") || channelTitle} style)`,
    suggestedTagline: `${profile.brandName} — ${dominantArchetypes[0]} crafted with ${channelTitle}-level pacing & visual craft`,
    accentColor: profile.accentColor,
    visualBible: profile.visualBible,
    narrationTone: profile.narrationTone,
    recommendedWorkflow: profile.recommendedWorkflow,
    thumbnailPlaybook: profile.thumbnailPlaybook,
    pacingStructure: [
      {
        segment: "Cold Open Hook",
        window: "0:00 – 0:06",
        tactic: `Immediate visual intrigue + core curiosity question (matching ${channelTitle}'s top-performing titles).`,
      },
      {
        segment: "Stakes & Promise",
        window: "0:06 – 0:35",
        tactic: "Establish why this story matters right now and preview the climax payoff without spoiling the answer.",
      },
      {
        segment: "Escalating Visual Chapters",
        window: "0:35 – 85%",
        tactic: "Refresh visual composition every 3.5–5s with character/environment shifts, mini-cliffhangers every 3 minutes.",
      },
      {
        segment: "Climax & Next-Video Loop",
        window: "Final 15%",
        tactic: "Deliver emotional/intellectual resolution and bridge seamlessly into the next episode or companion website/giveaway.",
      },
    ],
    hookTemplates,
    launchVideoIdeas,
    footerTemplate:
      `⚔️ EXPLORE ${profile.brandName.toUpperCase()}\n` +
      `🔔 Subscribe for weekly ${dominantArchetypes[0].toLowerCase()} episodes\n` +
      `💬 Drop your take on today's question in the comments below!`,
  };

  // 4. Optional AI Deep Synthesis if Cloud Studio has an OpenAI-compatible AI key configured
  let aiEnhanced = false;
  const aiCfg = options?.aiConfig;
  if (aiCfg?.apiKey && aiCfg?.baseUrl && aiCfg?.model) {
    try {
      const prompt =
        `You are an elite YouTube Strategist & Film Creative Director.\n` +
        `Reference channel analyzed: "${channelTitle}" (${subscriberText}, ${uploadsPerWeek} uploads/wk, ${shortsRatioPct}% Shorts).\n` +
        `Reference description: "${description.slice(0, 400)}"\n` +
        `Top recent video titles & views:\n` +
        topOutliers.map((v, i) => `${i + 1}. "${v.title}" (${v.views.toLocaleString()} views, ${v.durationText})`).join("\n") +
        `\n\nThe creator wants to launch a NEW ORIGINAL channel` +
        `${targetName ? ` named "${targetName}"` : ""}` +
        `${targetTopic ? ` focused on "${targetTopic}"` : ""} that models the pacing, hook psychology, and visual polish of "${channelTitle}" (100% original — no copying!).\n` +
        `Return ONLY valid JSON with keys: suggestedNiche (string), suggestedTagline (string), visualBible (string, ready for AI image/video generation, ending with "zero text, zero watermarks"), narrationTone (string), thumbnailPlaybook (array of 4 short strings), hookTemplates (array of 5 strings), launchVideoIdeas (array of 5 objects with title, format, hook, visualDirection).`;

      const aiResp = await fetch(`${aiCfg.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aiCfg.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: aiCfg.model,
          temperature: 0.7,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Return strictly valid JSON matching the requested schema." },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (aiResp.ok) {
        const aiJson = (await aiResp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const rawTxt = aiJson?.choices?.[0]?.message?.content || "";
        const parsed = JSON.parse(rawTxt);
        if (parsed && typeof parsed === "object") {
          blueprint = {
            ...blueprint,
            suggestedNiche: typeof parsed.suggestedNiche === "string" && parsed.suggestedNiche.trim() ? parsed.suggestedNiche.trim() : blueprint.suggestedNiche,
            suggestedTagline: typeof parsed.suggestedTagline === "string" && parsed.suggestedTagline.trim() ? parsed.suggestedTagline.trim() : blueprint.suggestedTagline,
            visualBible: typeof parsed.visualBible === "string" && parsed.visualBible.trim() ? parsed.visualBible.trim() : blueprint.visualBible,
            narrationTone: typeof parsed.narrationTone === "string" && parsed.narrationTone.trim() ? parsed.narrationTone.trim() : blueprint.narrationTone,
            thumbnailPlaybook: Array.isArray(parsed.thumbnailPlaybook) && parsed.thumbnailPlaybook.length ? parsed.thumbnailPlaybook.slice(0, 5) : blueprint.thumbnailPlaybook,
            hookTemplates: Array.isArray(parsed.hookTemplates) && parsed.hookTemplates.length ? parsed.hookTemplates.slice(0, 5) : blueprint.hookTemplates,
            launchVideoIdeas: Array.isArray(parsed.launchVideoIdeas) && parsed.launchVideoIdeas.length ? parsed.launchVideoIdeas.slice(0, 5) : blueprint.launchVideoIdeas,
          };
          aiEnhanced = true;
        }
      }
    } catch {
      // Deterministic blueprint already complete — never fail analysis on optional LLM error
    }
  }

  return {
    ok: true,
    analyzedAt: new Date().toISOString(),
    sourceInput: rawInput.trim(),
    channel: {
      channelId,
      title: channelTitle,
      handle,
      url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${channelId}`,
      avatarUrl,
      subscriberText,
      description: description.slice(0, 500),
    },
    metrics: {
      videoCountAnalyzed: videos.length,
      medianViews,
      avgViews,
      topViews,
      shortsRatioPct,
      uploadsPerWeek,
      avgTitleLength,
      avgTitleWords,
      questionTitlePct,
      colonTitlePct,
      numberTitlePct,
      capsEmphasisPct,
      preferredDays,
      topKeywords,
      dominantArchetypes,
    },
    videos,
    topOutliers,
    blueprint,
    aiEnhanced,
  };
}
