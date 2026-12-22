"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Film,
  Flame,
  History,
  Palette,
  Rocket,
  Search,
  Tv,
  Video,
  Wand2,
  Zap,
} from "lucide-react";
import { MovieTimeCrest, ThemeToggle } from "@/components/ui/StudioBrand";
import { StudioAppSidebar } from "@/components/ui/StudioAppSidebar";

type AnalyzedVideo = {
  videoId: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  publishedAt: string;
  views: number;
  durationText: string;
  isShort: boolean;
  descriptionSnippet: string;
};

type StyleBlueprint = {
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
};

type AnalysisData = {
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
  blueprint: StyleBlueprint;
  aiEnhanced: boolean;
};

type HistoryRow = {
  id: string;
  channelTitle: string;
  channelHandle: string;
  targetTopic: string;
  createdAt: string;
  analysis: AnalysisData;
};

export default function ChannelAnalyzerPage() {
  const [channelUrl, setChannelUrl] = useState("");
  const [targetName, setTargetName] = useState("");
  const [targetTopic, setTargetTopic] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisData | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);

  // Editable New Channel Form (auto-populated by Analyzer!)
  const [form, setForm] = useState({
    name: "",
    id: "",
    niche: "",
    tagline: "",
    youtubeHandle: "",
    websiteUrl: "",
    shopifyUrl: "",
    visualBible: "",
    tone: "",
    footerTemplate: "",
    accentColor: "#E2BE78",
  });

  const loadHistory = async () => {
    try {
      const r = await fetch("/api/channel-analyzer", { cache: "no-store" });
      const d = await r.json();
      if (d?.ok && Array.isArray(d.analyses)) setHistory(d.analyses);
    } catch {}
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const populateForm = (data: AnalysisData) => {
    const bp = data.blueprint;
    setForm({
      name: targetName.trim() || bp.suggestedName || "",
      id: bp.suggestedSlug || "",
      niche: bp.suggestedNiche || "",
      tagline: bp.suggestedTagline || "",
      youtubeHandle: "",
      websiteUrl: "",
      shopifyUrl: "",
      visualBible: bp.visualBible || "",
      tone: bp.narrationTone || "",
      footerTemplate: bp.footerTemplate || "",
      accentColor: bp.accentColor || "#E2BE78",
    });
  };

  const runAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelUrl.trim()) {
      setError("Paste a YouTube channel URL, @handle, or video link to analyze.");
      return;
    }
    setAnalyzing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/channel-analyzer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelUrl: channelUrl.trim(),
          targetChannelName: targetName.trim(),
          targetTopic: targetTopic.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Channel analysis failed.");
        return;
      }
      setResult(data);
      populateForm(data);
      loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setAnalyzing(false);
    }
  };

  const createChannelWorkspace = async () => {
    if (!form.name.trim()) {
      setError("Enter a name for your new Channel / Brand Workspace.");
      return;
    }
    setCreating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/channel-analyzer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_brand",
          brand: {
            id: form.id.trim() || undefined,
            name: form.name.trim(),
            niche: form.niche.trim(),
            tagline: form.tagline.trim(),
            youtubeHandle: form.youtubeHandle.trim(),
            websiteUrl: form.websiteUrl.trim(),
            shopifyUrl: form.shopifyUrl.trim(),
            visualBible: form.visualBible.trim(),
            tone: form.tone.trim(),
            footerTemplate: form.footerTemplate.trim(),
            accentColor: form.accentColor || "#E2BE78",
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not create channel workspace.");
        return;
      }
      setSuccessMsg(
        `Created & synced "${form.name}" (${data.id}) to Cloud Studio with its modeled Visual Style Bible, Narration Tone & Launch Blueprint!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save channel");
    } finally {
      setCreating(false);
    }
  };

  return (
    <StudioAppSidebar activeNav="channel-analyzer">
    <div className="min-h-screen bg-[#F6F5F1] text-[#161614]">
      <header className="sticky top-0 z-20 border-b border-[#E5E2DA] bg-[#F6F5F1]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3 xl:flex-nowrap">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Local Studio
            </Link>
            <MovieTimeCrest size={28} />
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 truncate font-editorial text-base font-normal text-[#161614]">
                <Tv className="h-4 w-4 shrink-0 text-[#C84B31]" /> YouTube Channel Style Analyzer
              </h1>
              <p className="truncate text-xs text-[#5E5C55]">
                Model hooks, pacing &amp; visual DNA into a 1-click Channel Workspace.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href="/fleet"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#C84B31]"
            >
              <Zap className="h-3.5 w-3.5 text-[#C84B31]" /> GPU Fleet
            </Link>
            <a
              href="https://studio.chroniclesofarda.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5C9C2] bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:border-[#C84B31]"
            >
              Cloud Studio <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {/* Step 1: Reference Channel Input */}
        <form
          onSubmit={runAnalysis}
          className="rounded-2xl border border-[#E5E2DA] bg-white p-6 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#C84B31]">
                Step 1 · Analyze Any Reference YouTube Channel
              </div>
              <p className="mt-1 text-xs text-[#5E5C55]">
                Paste any channel URL, <code>@handle</code>, or video URL — the engine scans recent &amp; outlier videos to model pacing, hook psychology, thumbnail rules, and AI visual prompt DNA.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["@ChroniclesOfArdaTV", "@Veritasium", "@Kurzgesagt", "@LEMMiNO"].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setChannelUrl(sample)}
                  className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] text-[#5E5C55] hover:border-[#C84B31] hover:text-[#C84B31]"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <label htmlFor="ca-channel-url" className="block text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                Reference YouTube Channel URL or @handle
              </label>
              <input
                id="ca-channel-url"
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                placeholder="https://youtube.com/@Veritasium or @ChannelHandle"
                className="mt-1 w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#161614] placeholder:text-[#8A877E]"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="ca-target-name" className="block text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                Your New Channel Name (Optional)
              </label>
              <input
                id="ca-target-name"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="e.g. Norse Saga Cinema"
                className="mt-1 w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#161614] placeholder:text-[#8A877E]"
              />
            </div>
            <div className="md:col-span-4">
              <label htmlFor="ca-target-topic" className="block text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                Your New Channel Topic / Niche (Optional)
              </label>
              <input
                id="ca-target-topic"
                value={targetTopic}
                onChange={(e) => setTargetTopic(e.target.value)}
                placeholder="e.g. Viking Mythology & Ancient Legends"
                className="mt-1 w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#161614] placeholder:text-[#8A877E]"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C84B31] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#AE3D26] disabled:opacity-60"
            >
              <Search className={`h-4 w-4 ${analyzing ? "animate-pulse" : ""}`} />
              {analyzing ? "Scanning Videos & Modeling Style..." : "Analyze Channel & Model Style"}
            </button>
            {history.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5E5C55]">
                <History className="h-3.5 w-3.5 text-[#C84B31]" />
                <span>Recent:</span>
                {history.slice(0, 4).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setResult(h.analysis);
                      populateForm(h.analysis);
                    }}
                    className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] text-[#161614] hover:border-[#C84B31]"
                  >
                    {h.channelTitle}
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>

        {error && (
          <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-800">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {result && (
          <>
            {/* Reference Channel Overview & Metrics */}
            <section className="rounded-2xl border border-[#E5E2DA] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  {result.channel.avatarUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={result.channel.avatarUrl}
                      alt={result.channel.title}
                      className="h-14 w-14 rounded-full border border-[#C84B31]/40 object-cover"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-editorial text-xl font-normal text-[#161614]">{result.channel.title}</h2>
                      <span className="rounded-full bg-[#EFECE6] px-2.5 py-0.5 text-[11px] font-bold text-[#C84B31]">
                        {result.channel.subscriberText}
                      </span>
                      {result.aiEnhanced && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          AI-Synthesized Blueprint
                        </span>
                      )}
                    </div>
                    <p className="mt-1 max-w-2xl text-xs text-[#5E5C55] line-clamp-2">
                      {result.channel.description || result.channel.url}
                    </p>
                  </div>
                </div>
                <a
                  href={result.channel.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#161614] hover:border-[#C84B31]"
                >
                  Open on YouTube <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: "Videos Scanned", val: String(result.metrics.videoCountAnalyzed) },
                  { label: "Median Views", val: result.metrics.medianViews.toLocaleString() },
                  { label: "Top Video Views", val: result.metrics.topViews.toLocaleString() },
                  { label: "Upload Cadence", val: `${result.metrics.uploadsPerWeek}/week` },
                  { label: "Shorts Mix", val: `${result.metrics.shortsRatioPct}%` },
                  { label: "Avg Title Length", val: `${result.metrics.avgTitleWords} words` },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                      {stat.label}
                    </div>
                    <div className="mt-1 text-base font-bold text-[#161614] tabular-nums">{stat.val}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {result.metrics.dominantArchetypes.map((a) => (
                  <span key={a} className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                    {a}
                  </span>
                ))}
                <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1 text-[11px] text-[#5E5C55]">
                  Questions: {result.metrics.questionTitlePct}%
                </span>
                <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1 text-[11px] text-[#5E5C55]">
                  Colons/Splits: {result.metrics.colonTitlePct}%
                </span>
                <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1 text-[11px] text-[#5E5C55]">
                  Numbers: {result.metrics.numberTitlePct}%
                </span>
                {result.metrics.preferredDays.length > 0 && (
                  <span className="rounded-full border border-[#E5C9C2] bg-[#FDF6F4] px-3 py-1 text-[11px] text-[#C84B31]">
                    Best Days: {result.metrics.preferredDays.join(", ")}
                  </span>
                )}
              </div>

              {/* Top Performing Outlier Videos */}
              {result.topOutliers.length > 0 && (
                <div className="mt-6">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C84B31]">
                    <Flame className="h-3.5 w-3.5" /> Top Performing Reference Videos
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {result.topOutliers.map((v) => (
                      <a
                        key={v.videoId}
                        href={v.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] transition hover:border-[#C84B31]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={v.thumbnailUrl}
                          alt={v.title}
                          className="aspect-video w-full object-cover"
                        />
                        <div className="p-2.5">
                          <div className="line-clamp-2 text-xs font-semibold text-[#161614]">{v.title}</div>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5E5C55]">
                            <span>{v.views.toLocaleString()} views</span>
                            <span className="rounded bg-[#EFECE6] px-1.5 py-0.5 text-[10px]">
                              {v.durationText || (v.isShort ? "Short" : "Video")}
                            </span>
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Step 2: Extracted Style Model & Launch Ideas */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-6">
                <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C84B31]">
                    <Wand2 className="h-3.5 w-3.5" /> Modeled Hook Formulas &amp; Pacing Structure
                  </div>
                  <div className="mt-3 space-y-2">
                    {result.blueprint.hookTemplates.map((h, i) => (
                      <div key={i} className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]">
                        {h}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 space-y-2">
                    {result.blueprint.pacingStructure.map((p, i) => (
                      <div key={i} className="flex gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-xs">
                        <span className="shrink-0 rounded bg-[#FDF6F4] px-2 py-0.5 font-mono text-[10px] font-bold text-[#C84B31]">
                          {p.window}
                        </span>
                        <div>
                          <div className="font-semibold text-[#161614]">{p.segment}</div>
                          <div className="text-[11px] text-[#5E5C55]">{p.tactic}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A17525]">
                    <Palette className="h-3.5 w-3.5" /> Thumbnail Playbook &amp; GPU Model Combo
                  </div>
                  <div className="mt-2 rounded-lg border border-[#E5E2DA] bg-[#FAF6EE] px-3 py-2 text-xs font-semibold text-[#161614]">
                    Recommended Pipeline: {result.blueprint.recommendedWorkflow}
                  </div>
                  <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs text-[#5E5C55]">
                    {result.blueprint.thumbnailPlaybook.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    <Video className="h-3.5 w-3.5" /> 5 Original Launch Video Concepts
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {result.blueprint.launchVideoIdeas.map((idea, i) => (
                      <div key={i} className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#161614]">{idea.title}</span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            {idea.format}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#5E5C55]">
                          <strong className="text-[#C84B31]">Hook:</strong> {idea.hook}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5E5C55]">
                          <strong className="text-[#161614]">Visuals:</strong> {idea.visualDirection}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Step 3: 1-Click New Channel Setup Form (Pre-Filled!) */}
              <div className="lg:col-span-6">
                <div className="sticky top-24 rounded-2xl border border-[#E5E2DA] bg-white p-6 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C84B31]">
                        <Rocket className="h-3.5 w-3.5" /> Step 2 · Launch New Channel With Modeled Style
                      </div>
                      <p className="mt-1 text-xs text-[#5E5C55]">
                        Auto-filled from {result.channel.title}&apos;s style DNA. Customize anything below, then click Create Channel Workspace to sync straight to Cloud Studio.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="ca-form-name" className="block text-[11px] font-semibold text-[#5E5C55]">
                          New Channel / Brand Name
                        </label>
                        <input
                          id="ca-form-name"
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                        />
                      </div>
                      <div>
                        <label htmlFor="ca-form-slug" className="block text-[11px] font-semibold text-[#5E5C55]">
                          Workspace Slug ID
                        </label>
                        <input
                          id="ca-form-slug"
                          value={form.id}
                          onChange={(e) => setForm({ ...form, id: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="ca-form-niche" className="block text-[11px] font-semibold text-[#5E5C55]">
                          Niche / Archetype
                        </label>
                        <input
                          id="ca-form-niche"
                          value={form.niche}
                          onChange={(e) => setForm({ ...form, niche: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                        />
                      </div>
                      <div>
                        <label htmlFor="ca-form-yt" className="block text-[11px] font-semibold text-[#5E5C55]">
                          YouTube Handle (Optional)
                        </label>
                        <input
                          id="ca-form-yt"
                          value={form.youtubeHandle}
                          onChange={(e) => setForm({ ...form, youtubeHandle: e.target.value })}
                          placeholder="@YourNewChannel"
                          className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="ca-form-tagline" className="block text-[11px] font-semibold text-[#5E5C55]">
                        Channel Tagline
                      </label>
                      <input
                        id="ca-form-tagline"
                        value={form.tagline}
                        onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                      />
                    </div>

                    <div>
                      <label htmlFor="ca-form-bible" className="block text-[11px] font-semibold text-[#C84B31]">
                        Visual Style Bible (Auto-Enforced on FLUX / Z-Image / MiniMax-H3 / LTX)
                      </label>
                      <textarea
                        id="ca-form-bible"
                        rows={4}
                        value={form.visualBible}
                        onChange={(e) => setForm({ ...form, visualBible: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs leading-relaxed text-[#161614]"
                      />
                    </div>

                    <div>
                      <label htmlFor="ca-form-tone" className="block text-[11px] font-semibold text-[#5E5C55]">
                        Narration Tone &amp; Voice Pacing
                      </label>
                      <textarea
                        id="ca-form-tone"
                        rows={2}
                        value={form.tone}
                        onChange={(e) => setForm({ ...form, tone: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                      />
                    </div>

                    <div>
                      <label htmlFor="ca-form-footer" className="block text-[11px] font-semibold text-[#5E5C55]">
                        YouTube Description Footer Template
                      </label>
                      <textarea
                        id="ca-form-footer"
                        rows={3}
                        value={form.footerTemplate}
                        onChange={(e) => setForm({ ...form, footerTemplate: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingPreset}
                        onClick={async () => {
                          if (!result) return;
                          setSavingPreset(true);
                          setError(null);
                          try {
                            const res = await fetch("/api/workflow-presets", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "save",
                                preset: {
                                  name: `${form.name || result.channel.title} · Style DNA`,
                                  tagline: `${result.blueprint.recommendedWorkflow}`,
                                  useCppMotionGuide: true,
                                  useComfyUiPro: true,
                                  targetEngine: "local_mlx_ltx23",
                                  productionFormat: "feature_movie_scene",
                                  defaultDurationSec: 60,
                                  captionStyle: "tolkien_gold",
                                  negativePrompt: "wings, blurry, morphing, extra limbs, text, watermark",
                                  cfg: 3.5,
                                  controlWeight: 0.85,
                                },
                              }),
                            });
                            const d = await res.json();
                            if (d.ok) {
                              setSuccessMsg(`Saved "${d.preset.name}" to your Active Studio Workflow Presets!`);
                            }
                          } finally {
                            setSavingPreset(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5C9C2] bg-[#FDF6F4] px-3 py-2 text-xs font-semibold text-[#C84B31] hover:border-[#C84B31] disabled:opacity-50"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        {savingPreset ? "Saving Preset..." : "Save Style DNA as Studio Workflow Preset"}
                      </button>
                      <Link
                        href="/projects/5c5af5a5-878c-466f-b648-4421502771f7?stage=showdown"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                      >
                        Open Showdown Lab <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={createChannelWorkspace}
                      disabled={creating}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C84B31] py-3 text-xs font-semibold text-white transition hover:bg-[#AE3D26] disabled:opacity-60"
                    >
                      <Film className="h-4 w-4" />
                      {creating ? "Creating Channel Workspace..." : "Create New Channel Workspace in Studio"}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
    </StudioAppSidebar>
  );
}
