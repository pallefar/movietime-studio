"use client";

import { useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Subtitles,
  Youtube,
} from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle } from "@/lib/types";

interface ReleaseLanguageAsset {
  code: string;
  label: string;
  thumbnailPath?: string;
  audioPath?: string;
  audioSizeMb?: number;
  srtPath?: string;
  vttPath?: string;
}

interface ReleaseVideoPackage {
  slug: string;
  title: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  studioUrl?: string;
  mp4Path?: string;
  mp4Name?: string;
  mp4SizeMb?: number;
  thumbnailPath?: string;
  languages: ReleaseLanguageAsset[];
}

interface ChannelPackageInfo {
  channelName?: string;
  channelHandle?: string;
  channelId?: string;
  channelUrl?: string;
  studioUrl?: string;
  bannerPath?: string;
  avatarPath?: string;
  watermarkPath?: string;
  guidePath?: string;
}

interface ReleaseData {
  hasRelease: boolean;
  channel: ChannelPackageInfo;
  packages: ReleaseVideoPackage[];
}

interface ExplainerRecipe {
  id: string;
  mode: "book_summary" | "character" | "location" | "prop";
  title: string;
  subtitle: string;
  targetId?: string;
  matchedShotCount: number;
  estimatedSourceMin: number;
  suggestedDurationMin: number;
}

interface ExplainerData {
  brollLibrary: { readyShotCount: number; totalReadyMin: number };
  recipes: ExplainerRecipe[];
  explainers: Array<{
    slug: string;
    title: string;
    mp4Path: string;
    srtPath?: string;
    sizeMb: number;
    createdAt: string;
  }>;
}

interface UnifiedGalleryItem {
  id: string;
  title: string;
  category: "book_animation" | "explainers" | "shorts" | "labs" | "assets";
  sub: string;
  launchReady: boolean;
  aspectHint: "16:9" | "9:16";
  source: "local" | "cloud" | "hybrid";
  streamUrl: string;
  r2Key?: string;
  suggestedThumbR2Key?: string;
  localRelPath?: string;
  sizeMb: number;
  updatedAt: string;
}

export function ReleaseHubStage({ bundle }: { bundle: ProjectBundle }) {
  const [data, setData] = useState<ReleaseData | null>(null);
  const [explainerData, setExplainerData] = useState<ExplainerData | null>(null);
  const [galleryItems, setGalleryItems] = useState<UnifiedGalleryItem[]>([]);
  const [galCat, setGalCat] = useState<"launch" | "book_animation" | "explainers" | "shorts" | "labs">("launch");
  const [galSub, setGalSub] = useState<string>("all");
  const [galQuery, setGalQuery] = useState("");
  const [galStatusMsg, setGalStatusMsg] = useState<string | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<ExplainerRecipe | null>(null);
  const [explainerTitle, setExplainerTitle] = useState("");
  const [explainerScript, setExplainerScript] = useState("");
  const [explainerVoice, setExplainerVoice] = useState<"Orus" | "Aoede">("Orus");
  const [buildingExplainer, setBuildingExplainer] = useState(false);
  const [explainerMsg, setExplainerMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSlug, setActiveSlug] = useState<string>("");
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [playingAudioLabel, setPlayingAudioLabel] = useState<string>("");

  const loadReleases = async () => {
    setLoading(true);
    try {
      const [res, expRes, galRes] = await Promise.all([
        fetch(`/api/projects/${bundle.project.id}/releases`),
        fetch(`/api/projects/${bundle.project.id}/explainers`),
        fetch(`/api/projects/${bundle.project.id}/gallery`),
      ]);
      if (res.ok) {
        const json = (await res.json()) as ReleaseData;
        setData(json);
        if (json.packages.length > 0) {
          setActiveSlug((prev) => prev || json.packages[0].slug);
        }
      }
      if (expRes.ok) {
        setExplainerData((await expRes.json()) as ExplainerData);
      }
      if (galRes.ok) {
        const gJson = (await galRes.json()) as { items?: UnifiedGalleryItem[] };
        setGalleryItems(gJson.items || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGalleryAction = async (
    action: "push_youtube" | "move_category",
    item: UnifiedGalleryItem,
    nextCategory?: string
  ) => {
    if (!item.r2Key) {
      setGalStatusMsg("This file is local-only right now — sync to Cloud R2 first to publish or recategorize remotely.");
      return;
    }
    setGalStatusMsg(action === "push_youtube" ? `Queuing "${item.title}" to Cloud YouTube Publisher...` : `Moving "${item.title}"...`);
    const res = await fetch(`/api/projects/${bundle.project.id}/gallery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        r2Key: item.r2Key,
        title: item.title,
        thumbnailR2Key: item.suggestedThumbR2Key || "",
        category: nextCategory || item.category,
        privacy: "public",
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setGalStatusMsg(d.error || "Action failed");
      return;
    }
    setGalStatusMsg(
      action === "push_youtube"
        ? `Queued YouTube upload (${String(d.id || "").slice(0, 8)}) cleanly!`
        : `Moved "${item.title}" to ${(nextCategory || "auto").toUpperCase()}.`
    );
    await loadReleases();
  };

  const handleBuildExplainer = async () => {
    if (!explainerTitle.trim() || !explainerScript.trim()) return;
    setBuildingExplainer(true);
    setExplainerMsg(null);
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/explainers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: explainerTitle.trim(),
          mode: selectedRecipe?.mode || "custom",
          targetId: selectedRecipe?.targetId,
          script: explainerScript.trim(),
          voiceId: explainerVoice,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setExplainerMsg(json.error || "Failed to assemble explainer");
      } else {
        setExplainerMsg(`Built ${json.slug}.mp4 (${json.durationSec}s) using existing B-roll!`);
        await loadReleases();
      }
    } finally {
      setBuildingExplainer(false);
    }
  };

  useEffect(() => {
    loadReleases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle.project.id]);

  const activePkg =
    data?.packages.find((p) => p.slug === activeSlug) || data?.packages[0] || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C84B31]">
            08 · Global Distribution & YouTube Hub
          </p>
          <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#161614]">
            {bundle.project.title} — Release Packages
          </h2>
          <p className="mt-1 text-xs text-[#5E5C55]">
            All exported 1080p YouTube masters, channel branding artwork, 15-language dubbed audio
            tracks, localized thumbnails, and synced `.srt`/`.vtt` subtitles in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data?.channel?.channelUrl && (
            <a
              href={data.channel.channelUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C84B31] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#A93B24]"
            >
              <Youtube className="h-3.5 w-3.5" />
              {data.channel.channelHandle || data.channel.channelName || "Open Channel"}
              <ExternalLink className="h-3 w-3 opacity-80" />
            </a>
          )}
          {data?.channel?.studioUrl && (
            <a
              href={data.channel.studioUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
            >
              YouTube Studio
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <button
            onClick={loadReleases}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* CATEGORIZED CINEMA GALLERY & LAUNCHPAD (Unified Local + Cloud R2) */}
      <section className="rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE6] pb-3.5">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C84B31]">
              Categorized Media Vault · Launchpad vs Workflow Labs
            </p>
            <h3 className="font-serif text-lg font-semibold text-[#161614]">
              Cinema Gallery ({galleryItems.length} assets synced across Local + Cloud R2)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={galQuery}
              onChange={(e) => setGalQuery(e.target.value)}
              placeholder="Search title, part, language..."
              className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#161614]"
            />
          </div>
        </div>

        {/* Top Category Tabs */}
        <div className="mt-3.5 flex flex-wrap gap-2">
          {(
            [
              ["launch", "🚀 Ready for Launch", galleryItems.filter((x) => x.launchReady).length],
              ["book_animation", "📖 Book Animations", galleryItems.filter((x) => x.category === "book_animation").length],
              ["explainers", "🎙️ Explainers & Docs", galleryItems.filter((x) => x.category === "explainers").length],
              ["shorts", "⚡ Shorts (9:16)", galleryItems.filter((x) => x.category === "shorts").length],
              ["labs", "🧪 Workflow Labs", galleryItems.filter((x) => x.category === "labs").length],
            ] as const
          ).map(([id, label, cnt]) => {
            const active = galCat === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setGalCat(id);
                  setGalSub(id === "book_animation" ? "masters" : id === "labs" ? "experiments" : "all");
                }}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[#161614] bg-[#161614] text-white"
                    : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#161614]"
                }`}
              >
                <span>{label}</span>
                <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${active ? "bg-white/20 text-white" : "bg-white text-[#5E5C55]"}`}>
                  {cnt}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sub-filters */}
        {galCat === "book_animation" && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {([["masters", "🎬 Episode Masters"], ["shots", "🎞️ 1080p Storyboard Shots"], ["all", "All Book Video"]] as const).map(([s, lbl]) => (
              <button
                key={s}
                onClick={() => setGalSub(s)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${galSub === s ? "bg-[#C84B31] text-white" : "bg-[#EFECE6] text-[#5E5C55] hover:text-[#161614]"}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
        {galCat === "shorts" && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {([["all", "All 9:16 Shorts"], ["hooks", "Saga & Explainer Hooks"], ["en", "EN"], ["es", "ES"], ["pt", "PT-BR"]] as const).map(([s, lbl]) => (
              <button
                key={s}
                onClick={() => setGalSub(s)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${galSub === s ? "bg-[#C84B31] text-white" : "bg-[#EFECE6] text-[#5E5C55] hover:text-[#161614]"}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
        {galCat === "labs" && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {([["experiments", "🧪 Showdowns & Workflow Tests"], ["raw_beats", "⚙️ Raw Pipeline Micro-Beats"], ["all", "All Lab Outputs"]] as const).map(([s, lbl]) => (
              <button
                key={s}
                onClick={() => setGalSub(s)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${galSub === s ? "bg-[#C84B31] text-white" : "bg-[#EFECE6] text-[#5E5C55] hover:text-[#161614]"}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        {galStatusMsg && (
          <div className="mt-3 rounded-lg border border-[#E2BE78] bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#7C4D00]">
            {galStatusMsg}
          </div>
        )}

        {(() => {
          const q = galQuery.trim().toLowerCase();
          const filtered = galleryItems.filter((it) => {
            if (galCat === "launch") {
              if (!it.launchReady) return false;
            } else {
              if (it.category !== galCat) return false;
              if (galSub !== "all" && it.sub !== galSub) return false;
            }
            if (q && !(it.title.toLowerCase().includes(q) || (it.r2Key || "").toLowerCase().includes(q))) return false;
            return true;
          });
          if (filtered.length === 0) {
            return (
              <div className="mt-4 rounded-lg border border-dashed border-[#D6D2C7] bg-[#FAF9F6] p-6 text-center text-xs text-[#5E5C55]">
                No videos match this category filter yet.
              </div>
            );
          }
          return (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.slice(0, 60).map((it) => (
                <div key={it.id} className="flex flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#FAF9F6]">
                  <div className="relative bg-black">
                    <video
                      controls
                      preload="none"
                      src={it.streamUrl}
                      className={it.aspectHint === "9:16" ? "h-72 w-full object-contain" : "aspect-video w-full object-cover"}
                    />
                    <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#E2BE78]">
                      {it.category === "book_animation" ? (it.sub === "shots" ? "1080P SHOT" : "BOOK MASTER") : it.category.toUpperCase()}
                    </span>
                    <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#161614]">
                      {it.source.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <p className="truncate text-xs font-semibold text-[#161614]" title={it.title}>
                        {it.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#8A877E]">
                        {it.sizeMb} MB · {it.sub}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <span className="rounded bg-[#EFECE6] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#3F3E39]">
                          {it.aspectHint === "9:16" ? "9:16 Vertical" : "1080p24 Cinema"}
                        </span>
                        {it.launchReady && (
                          <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-800">
                            -14 LUFS · OAuth-Safe
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        {it.r2Key && (
                          <button
                            onClick={() => handleGalleryAction("push_youtube", it)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#C84B31] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#A93B24]"
                          >
                            <Youtube className="h-3 w-3" />
                            Push YT
                          </button>
                        )}
                        <a
                          href={it.streamUrl}
                          download
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                        >
                          <Download className="h-3 w-3" />
                          Save
                        </a>
                      </div>
                      {it.r2Key && (
                        <select
                          value={it.category}
                          onChange={(e) => handleGalleryAction("move_category", it, e.target.value)}
                          className="rounded border border-[#E5E2DA] bg-white px-1.5 py-0.5 text-[10px] text-[#5E5C55]"
                          title="Move category in Cloud Studio"
                        >
                          <option value="book_animation">Book</option>
                          <option value="explainers">Explainer</option>
                          <option value="shorts">Short</option>
                          <option value="labs">Labs</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>

      {loading && !data ? (
        <div className="flex items-center justify-center rounded-xl border border-[#E5E2DA] bg-white py-16 text-sm text-[#5E5C55]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Scanning release packages...
        </div>
      ) : !data?.hasRelease ? (
        <div className="rounded-xl border border-dashed border-[#D6D2C7] bg-white p-10 text-center">
          <Globe className="mx-auto h-8 w-8 text-[#8A877E]" />
          <h3 className="mt-3 font-serif text-lg font-semibold text-[#161614]">
            No YouTube Release Packages Exported Yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#5E5C55]">
            Once an episode is exported to `youtube_release/`, its 1080p MP4s, channel branding
            kit, multi-language audio tracks, localized thumbnails, and `.srt` subtitles will
            automatically appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Channel Branding Kit */}
          {(data.channel.bannerPath || data.channel.avatarPath) && (
            <section className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
              <div className="flex items-center justify-between border-b border-[#EFECE6] px-5 py-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-[#C84B31]" />
                  <h3 className="text-sm font-semibold text-[#161614]">
                    Channel Branding Package{" "}
                    {data.channel.channelName ? `· ${data.channel.channelName}` : ""}
                  </h3>
                </div>
                {data.channel.guidePath && (
                  <a
                    href={mediaUrl(data.channel.guidePath) || "#"}
                    download
                    className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                  >
                    <FileText className="h-3 w-3" />
                    Channel Setup Guide (.md)
                  </a>
                )}
              </div>
              <div className="grid gap-4 p-5 md:grid-cols-12">
                {data.channel.bannerPath && (
                  <div className="md:col-span-7">
                    <div className="overflow-hidden rounded-lg border border-[#E5E2DA] bg-[#0B0B0C]">
                      <img
                        src={mediaUrl(data.channel.bannerPath) || ""}
                        alt="Channel Banner 2560x1440"
                        className="aspect-video w-full object-cover"
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#5E5C55]">
                      <span>YouTube Channel Banner (2560×1440)</span>
                      <a
                        href={mediaUrl(data.channel.bannerPath) || "#"}
                        download
                        className="font-medium text-[#C84B31] hover:underline"
                      >
                        Download JPG
                      </a>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4 md:col-span-5">
                  {data.channel.avatarPath && (
                    <div className="flex flex-col items-center justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                      <img
                        src={mediaUrl(data.channel.avatarPath) || ""}
                        alt="Channel Avatar 800x800"
                        className="h-28 w-28 rounded-full border-2 border-[#E5E2DA] object-cover shadow-xs"
                      />
                      <div className="mt-2 text-center">
                        <p className="text-[11px] font-semibold text-[#161614]">Avatar (800×800)</p>
                        <a
                          href={mediaUrl(data.channel.avatarPath) || "#"}
                          download
                          className="text-[10px] font-medium text-[#C84B31] hover:underline"
                        >
                          Download JPG
                        </a>
                      </div>
                    </div>
                  )}
                  {data.channel.watermarkPath && (
                    <div className="flex flex-col items-center justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                      <div className="flex h-28 w-28 items-center justify-center rounded-lg bg-[#161614]/90">
                        <img
                          src={mediaUrl(data.channel.watermarkPath) || ""}
                          alt="Watermark 150x150"
                          className="h-20 w-20 object-contain"
                        />
                      </div>
                      <div className="mt-2 text-center">
                        <p className="text-[11px] font-semibold text-[#161614]">
                          Watermark (150×150)
                        </p>
                        <a
                          href={mediaUrl(data.channel.watermarkPath) || "#"}
                          download
                          className="text-[10px] font-medium text-[#C84B31] hover:underline"
                        >
                          Download PNG
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Video Release Selector Tabs */}
          {data.packages.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {data.packages.map((pkg) => {
                  const active = pkg.slug === activePkg?.slug;
                  return (
                    <button
                      key={pkg.slug}
                      onClick={() => setActiveSlug(pkg.slug)}
                      className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                        active
                          ? "border-[#161614] bg-[#161614] text-white"
                          : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
                      }`}
                    >
                      <Film className="h-3.5 w-3.5" />
                      {pkg.title}
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          active ? "bg-white/15 text-white" : "bg-[#F2EFE8] text-[#5E5C55]"
                        }`}
                      >
                        {pkg.languages.length} langs
                      </span>
                    </button>
                  );
                })}
              </div>

              {activePkg && (
                <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
                  {/* Master Video Banner */}
                  <div className="grid gap-5 border-b border-[#EFECE6] p-5 md:grid-cols-12">
                    <div className="md:col-span-5">
                      {activePkg.thumbnailPath && (
                        <div className="overflow-hidden rounded-lg border border-[#E5E2DA] bg-[#0B0B0C]">
                          <img
                            src={mediaUrl(activePkg.thumbnailPath) || ""}
                            alt={activePkg.title}
                            className="aspect-video w-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col justify-between md:col-span-7">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                          Master 1080p24 YouTube Release
                        </p>
                        <h3 className="mt-1 font-serif text-xl font-semibold text-[#161614]">
                          {activePkg.title}
                        </h3>
                        <p className="mt-1 font-mono text-xs text-[#5E5C55]">
                          {activePkg.mp4Name}
                          {activePkg.mp4SizeMb ? ` · ${activePkg.mp4SizeMb} MB` : ""}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {activePkg.youtubeUrl && (
                          <a
                            href={activePkg.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C84B31] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#A93B24]"
                          >
                            <Youtube className="h-3.5 w-3.5" />
                            Watch on YouTube
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {activePkg.studioUrl && (
                          <a
                            href={activePkg.studioUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                          >
                            <Globe className="h-3.5 w-3.5 text-[#C84B31]" />
                            YouTube Languages Page
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {activePkg.mp4Path && (
                          <a
                            href={mediaUrl(activePkg.mp4Path) || "#"}
                            download
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download 1080p MP4
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inline Audio Audition Bar */}
                  {playingAudioUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE6] bg-[#FAF9F6] px-5 py-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#161614]">
                        <Headphones className="h-3.5 w-3.5 text-[#C84B31]" />
                        Auditioning: {playingAudioLabel}
                      </div>
                      <audio
                        key={playingAudioUrl}
                        src={playingAudioUrl}
                        controls
                        autoPlay
                        className="h-8 w-full max-w-md"
                      />
                    </div>
                  )}

                  {/* Coordinated Multi-Language Grid */}
                  <div className="p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                        Coordinated Language Packages ({activePkg.languages.length} tracks)
                      </h4>
                      <span className="font-mono text-[10px] text-[#8A877E]">
                        Thumbnail + Synced Audio (.m4a) + Subtitles (.srt)
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {activePkg.languages.map((lang) => (
                        <div
                          key={lang.code}
                          className="overflow-hidden rounded-lg border border-[#E5E2DA] bg-[#FAF9F6]"
                        >
                          {lang.thumbnailPath && (
                            <img
                              src={mediaUrl(lang.thumbnailPath) || ""}
                              alt={`${activePkg.title} (${lang.label})`}
                              className="aspect-video w-full border-b border-[#E5E2DA] object-cover"
                            />
                          )}
                          <div className="p-3">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-semibold text-[#161614]">
                                {lang.label}
                              </span>
                              <span className="rounded bg-[#EAE6DC] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-[#5E5C55]">
                                {lang.code}
                              </span>
                            </div>

                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {lang.audioPath && (
                                <>
                                  <button
                                    onClick={() => {
                                      setPlayingAudioUrl(mediaUrl(lang.audioPath!) || null);
                                      setPlayingAudioLabel(`${activePkg.title} · ${lang.label}`);
                                    }}
                                    className="inline-flex items-center gap-1 rounded bg-[#161614] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
                                  >
                                    <Play className="h-2.5 w-2.5" />
                                    Listen
                                  </button>
                                  <a
                                    href={mediaUrl(lang.audioPath) || "#"}
                                    download={`${activePkg.slug}_${lang.code}.m4a`}
                                    className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                                  >
                                    <Headphones className="h-2.5 w-2.5" />
                                    .m4a
                                  </a>
                                </>
                              )}
                              {lang.srtPath && (
                                <a
                                  href={mediaUrl(lang.srtPath) || "#"}
                                  download={`${activePkg.slug}_${lang.code}.srt`}
                                  className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                                >
                                  <Subtitles className="h-2.5 w-2.5" />
                                  .srt
                                </a>
                              )}
                              {lang.thumbnailPath && (
                                <a
                                  href={mediaUrl(lang.thumbnailPath) || "#"}
                                  download={`${activePkg.slug}_${lang.code}_thumb.jpg`}
                                  className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                                >
                                  <ImageIcon className="h-2.5 w-2.5" />
                                  Thumb
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Deep-Dive Explainer & Lore Documentary Studio (Reuses Rendered B-Roll · Zero GPU!) */}
          {explainerData && (
            <section className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#C84B31]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#161614]">
                      Deep-Dive Explainer & Lore Documentary Studio (20–30 min · Zero GPU)
                    </h3>
                    <p className="text-[11px] text-[#5E5C55]">
                      Reuse your{" "}
                      <strong className="text-[#161614]">
                        {explainerData.brollLibrary.readyShotCount} rendered shots (
                        {explainerData.brollLibrary.totalReadyMin} min)
                      </strong>{" "}
                      to assemble character deep-dives, book explainers, and relic lore documentaries
                      at $0 GPU cost.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-5 p-5 lg:grid-cols-12">
                {/* Auto-Suggested Recipes */}
                <div className="space-y-2 lg:col-span-5">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                    Auto-Matched Explainer Recipes
                  </p>
                  <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                    {explainerData.recipes.map((r) => {
                      const active = selectedRecipe?.id === r.id;
                      return (
                        <button
                          key={r.id}
                          onClick={() => {
                            setSelectedRecipe(r);
                            setExplainerTitle(r.title);
                            if (!explainerScript) {
                              setExplainerScript(
                                `Welcome to Chronicles of Arda. In this deep-dive documentary, we explore ${r.title} — tracing its origins, pivotal moments, and lasting legacy across the Legendarium...`
                              );
                            }
                          }}
                          className={`w-full rounded-lg border p-3 text-left transition ${
                            active
                              ? "border-[#161614] bg-[#161614] text-white"
                              : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#161614]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">{r.title}</span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] ${
                                active ? "bg-white/15 text-white" : "bg-[#EAE6DC] text-[#5E5C55]"
                              }`}
                            >
                              {r.matchedShotCount} clips · ~{r.suggestedDurationMin}m
                            </span>
                          </div>
                          <p
                            className={`mt-1 line-clamp-2 text-[11px] ${
                              active ? "text-neutral-300" : "text-[#5E5C55]"
                            }`}
                          >
                            {r.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Documentary Script & Instant Zero-GPU Assembly */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={explainerTitle}
                      onChange={(e) => setExplainerTitle(e.target.value)}
                      placeholder="Documentary title (e.g. Melkor Explained in 25 Minutes)"
                      className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] sm:col-span-2"
                    />
                    <select
                      value={explainerVoice}
                      onChange={(e) => setExplainerVoice(e.target.value as "Orus" | "Aoede")}
                      className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
                    >
                      <option value="Orus">British Male Chronicler</option>
                      <option value="Aoede">Ethereal Female Narrator</option>
                    </select>
                  </div>

                  <textarea
                    rows={6}
                    value={explainerScript}
                    onChange={(e) => setExplainerScript(e.target.value)}
                    placeholder="Paste or write your 20–30 minute explainer / lore commentary script here. MovieTime Studio will synthesize Kokoro-82M neural narration and automatically cut matching B-roll clips from your rendered series with smooth 1080p crossfades..."
                    className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#5E5C55]">
                      {explainerMsg ||
                        "Outputs 1080p24 MP4 directly to youtube_release/explainers/ (zero GPU render)"}
                    </span>
                    <button
                      onClick={handleBuildExplainer}
                      disabled={buildingExplainer || !explainerTitle.trim() || !explainerScript.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#C84B31] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A93B24] disabled:opacity-40"
                    >
                      {buildingExplainer ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Film className="h-3.5 w-3.5" />
                      )}
                      {buildingExplainer ? "Assembling 1080p Explainer..." : "Assemble 1080p Explainer"}
                    </button>
                  </div>

                  {explainerData.explainers.length > 0 && (
                    <div className="space-y-1.5 border-t border-[#EFECE6] pt-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                        Generated Explainer Documentaries
                      </p>
                      {explainerData.explainers.map((ex) => (
                        <div
                          key={ex.slug}
                          className="flex items-center justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[#161614]">
                            {ex.title} <span className="font-mono text-[10px] text-[#8A877E]">({ex.sizeMb} MB)</span>
                          </span>
                          <a
                            href={mediaUrl(ex.mp4Path) || "#"}
                            download
                            className="inline-flex items-center gap-1 rounded bg-[#161614] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
                          >
                            <Download className="h-3 w-3" />
                            Download MP4
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
