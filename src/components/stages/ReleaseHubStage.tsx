"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  Film,
  Flame,
  Globe,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Play,
  RefreshCw,
  Subtitles,
  TrendingUp,
  Trophy,
  Youtube,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";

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

interface ShowdownMasterItem {
  runId: string;
  runTitle: string;
  variantLabel: string;
  engine: string;
  videoPath: string;
  isWinner: boolean;
}

export function ReleaseHubStage({
  bundle,
  onNavigateStage,
}: {
  bundle: ProjectBundle;
  onNavigateStage?: (stage: StudioStage) => void;
}) {
  const [data, setData] = useState<ReleaseData | null>(null);
  const [explainerData, setExplainerData] = useState<ExplainerData | null>(null);
  const [showdownMasters, setShowdownMasters] = useState<ShowdownMasterItem[]>([]);
  const [preview, setPreview] = useState<{ src: string; title: string; kind: "image" | "video" } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSlug, setActiveSlug] = useState<string>("");
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [playingAudioLabel, setPlayingAudioLabel] = useState<string>("");

  const loadReleases = async () => {
    setLoading(true);
    try {
      const [res, expRes, sdRes] = await Promise.all([
        fetch(`/api/projects/${bundle.project.id}/releases`),
        fetch(`/api/projects/${bundle.project.id}/explainers`),
        fetch(`/api/showdowns?projectId=${encodeURIComponent(bundle.project.id)}`),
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
      if (sdRes.ok) {
        const sdJson = await sdRes.json();
        const masters: ShowdownMasterItem[] = [];
        for (const run of sdJson.showdowns || []) {
          for (const v of run.variants || []) {
            if (!v.videoPath) continue;
            if (run.winnerVariantId === v.id || /master|final/i.test(v.videoPath)) {
              masters.push({
                runId: run.id,
                runTitle: run.title,
                variantLabel: v.label,
                engine: v.engine,
                videoPath: v.videoPath,
                isWinner: run.winnerVariantId === v.id,
              });
            }
          }
        }
        setShowdownMasters(masters);
      }
    } finally {
      setLoading(false);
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
            Compare &amp; Launch · Global Distribution &amp; YouTube Hub
          </p>
          <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#161614]">
            {bundle.project.title} — Release Packages
          </h2>
          <p className="mt-1 text-xs text-[#5E5C55]">
            All exported 1080p YouTube masters, channel branding artwork, 15-language dubbed audio
            tracks, localized thumbnails, and synced `.srt`/`.vtt` subtitles in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/channel-analyzer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
          >
            <TrendingUp className="h-3.5 w-3.5 text-[#C84B31]" /> Channel Analyzer
          </Link>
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
                    <div className="relative overflow-hidden rounded-lg border border-[#E5E2DA] bg-[#0B0B0C]">
                      <img
                        src={mediaUrl(data.channel.bannerPath) || ""}
                        alt="Channel Banner 2560x1440"
                        className="aspect-video w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({
                            src: mediaUrl(data.channel.bannerPath!) || "",
                            title: "YouTube Channel Banner (2560×1440)",
                            kind: "image",
                          })
                        }
                        aria-label="Expand channel banner"
                        className="absolute right-2.5 top-2.5 rounded bg-black/70 p-1.5 text-white hover:bg-[#C84B31]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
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
        </>
      )}

      {/* Showdown Masters & Winners Ready for Launch */}
          {showdownMasters.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#C84B31]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#161614]">
                      Showdown Masters Ready for Channel Release
                    </h3>
                    <p className="text-[11px] text-[#5E5C55]">
                      Promoted Showdown winners &amp; 60s/20s cinema masters synced directly from Showdown Lab.
                    </p>
                  </div>
                </div>
                {onNavigateStage && (
                  <button
                    type="button"
                    onClick={() => onNavigateStage("showdown")}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                  >
                    Open Showdown Lab <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="grid gap-3 p-5 md:grid-cols-2">
                {showdownMasters.map((m) => (
                  <div
                    key={`${m.runId}_${m.variantLabel}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#161614]">
                        <span className="truncate">{m.variantLabel}</span>
                        {m.isWinner && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            WINNER
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-[#5E5C55]">{m.runTitle}</div>
                      <div className="font-mono text-[10px] text-[#C84B31]">{m.engine}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({
                            src: mediaUrl(m.videoPath) || "",
                            title: m.variantLabel,
                            kind: "video",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                      >
                        <Maximize2 className="h-3 w-3" /> Preview
                      </button>
                      <a
                        href={mediaUrl(m.videoPath) || "#"}
                        download
                        className="inline-flex items-center gap-1 rounded bg-[#161614] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#C84B31]"
                      >
                        <Download className="h-3 w-3" /> MP4
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Explainers & Shorts Launchpad (Delegates Creation to Dedicated Studio Stage) */}
          {explainerData && (
            <section className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#C84B31]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#161614]">
                      Explainers &amp; Shorts Distribution Library
                    </h3>
                    <p className="text-[11px] text-[#5E5C55]">
                      <strong className="text-[#161614]">
                        {explainerData.brollLibrary.readyShotCount} rendered shots (
                        {explainerData.brollLibrary.totalReadyMin} min)
                      </strong>{" "}
                      available for lore documentaries &amp; 9:16 Shorts in Explainers &amp; Shorts.
                    </p>
                  </div>
                </div>
                {onNavigateStage && (
                  <button
                    type="button"
                    onClick={() => onNavigateStage("explainers")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26]"
                  >
                    Open Explainers &amp; Shorts <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="p-5">
                {explainerData.explainers.length > 0 ? (
                  <div className="grid gap-2.5 md:grid-cols-2">
                    {explainerData.explainers.map((ex) => (
                      <div
                        key={ex.slug}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#161614]">{ex.title}</div>
                          <div className="font-mono text-[10px] text-[#8A877E]">{ex.sizeMb} MB</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreview({
                                src: mediaUrl(ex.mp4Path) || "",
                                title: ex.title,
                                kind: "video",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2.5 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                          >
                            <Maximize2 className="h-3 w-3" /> Preview
                          </button>
                          <a
                            href={mediaUrl(ex.mp4Path) || "#"}
                            download
                            className="inline-flex items-center gap-1 rounded bg-[#161614] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
                          >
                            <Download className="h-3 w-3" /> MP4
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#E5E2DA] bg-[#FAF9F6] p-5 text-center text-xs text-[#5E5C55]">
                    No standalone Explainer documentaries built yet. Use{" "}
                    <strong>Direct &amp; Edit → Explainers &amp; Shorts</strong> to render one in minutes.
                  </div>
                )}
              </div>
            </section>
          )}

      {/* YouTube Launch Readiness Checklist */}
      <section className="rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#C84B31]" />
            <h3 className="text-sm font-semibold text-[#161614]">YouTube Launch Readiness Checklist</h3>
          </div>
          <span className="font-mono text-[11px] text-[#5E5C55]">
            {showdownMasters.length} Showdown Master(s) · {bundle.exports.length} NLE Export(s)
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            { label: "Cinema Master Ready", ok: showdownMasters.length > 0 || bundle.exports.length > 0 },
            { label: "Subtitle Sidecars (.srt/.vtt)", ok: Boolean(data?.packages.some((p) => p.languages.some((l) => l.srtPath))) || bundle.exports.some((e) => Boolean(e.srtPath)) },
            { label: "Channel Banner & Avatar Kit", ok: Boolean(data?.channel?.bannerPath || data?.channel?.avatarPath) },
            { label: "Explainer / Short Hook", ok: Boolean(explainerData?.explainers.length) },
          ].map((chk) => (
            <div
              key={chk.label}
              className="flex items-center gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2"
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${chk.ok ? "text-emerald-600" : "text-[#CBC7BC]"}`}
              />
              <span className={chk.ok ? "font-semibold text-[#161614]" : "text-[#8A877E]"}>
                {chk.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <MediaPreviewModal
        open={Boolean(preview)}
        src={preview?.src}
        title={preview?.title}
        kind={preview?.kind}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
