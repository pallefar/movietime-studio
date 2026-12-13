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
  Sparkles,
  Tv,
  Video,
  Wand2,
} from "lucide-react";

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
    <div className="min-h-screen bg-[#0B0C10] text-[#ECEEF4]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0F1118]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#D6DAE6] hover:border-[#E2BE78]/60 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Local Studio
            </Link>
            <div>
              <h1 className="flex items-center gap-2 text-base font-bold text-[#E2BE78]">
                <Tv className="h-4 w-4" /> YouTube Channel Style Analyzer &amp; Channel Builder
              </h1>
              <p className="text-xs text-[#9AA2B6]">
                Inspect any public YouTube channel&apos;s videos, hooks, cadence &amp; visual style DNA — then launch a new original Channel Workspace in 1 click.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/fleet"
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#D6DAE6] hover:border-[#E2BE78]/50 hover:text-white"
            >
              ⚡ GPU Fleet Wizard
            </Link>
            <a
              href="https://studio.chroniclesofarda.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2BE78]/40 bg-[#E2BE78]/10 px-3 py-1.5 text-xs font-semibold text-[#E2BE78] hover:bg-[#E2BE78]/20"
            >
              Cloud Studio <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {/* Step 1: Reference Channel Input */}
        <form
          onSubmit={runAnalysis}
          className="rounded-2xl border border-[#E2BE78]/35 bg-gradient-to-br from-[#161A26] via-[#12151F] to-[#0E1118] p-6 shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[#E2BE78]">
                Step 1 · Analyze Any Reference YouTube Channel
              </div>
              <p className="mt-1 text-xs text-[#9AA2B6]">
                Paste any channel URL, <code>@handle</code>, or video URL — the engine scans recent &amp; outlier videos to model pacing, hook psychology, thumbnail rules, and AI visual prompt DNA.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["@ChroniclesOfArdaTV", "@Veritasium", "@Kurzgesagt", "@LEMMiNO"].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setChannelUrl(sample)}
                  className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-[#C6CCE0] hover:border-[#E2BE78]/60 hover:text-[#E2BE78]"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9AA2B6]">
                Reference YouTube Channel URL or @handle
              </label>
              <input
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                placeholder="https://youtube.com/@Veritasium or @ChannelHandle"
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0C12] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6275] focus:border-[#E2BE78] focus:outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9AA2B6]">
                Your New Channel Name (Optional)
              </label>
              <input
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="e.g. Norse Saga Cinema"
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0C12] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6275] focus:border-[#E2BE78] focus:outline-none"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9AA2B6]">
                Your New Channel Topic / Niche (Optional)
              </label>
              <input
                value={targetTopic}
                onChange={(e) => setTargetTopic(e.target.value)}
                placeholder="e.g. Viking Mythology & Ancient Legends"
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0C12] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6275] focus:border-[#E2BE78] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E2BE78] px-5 py-2.5 text-xs font-bold text-[#0B0C10] shadow-lg transition hover:bg-[#F0D190] disabled:opacity-60"
            >
              {analyzing ? <Sparkles className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {analyzing ? "Scanning Videos & Modeling Style..." : "Analyze Channel & Model Style"}
            </button>
            {history.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#9AA2B6]">
                <History className="h-3.5 w-3.5 text-[#E2BE78]" />
                <span>Recent:</span>
                {history.slice(0, 4).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setResult(h.analysis);
                      populateForm(h.analysis);
                    }}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-[#E6E9F2] hover:border-[#E2BE78]/50"
                  >
                    {h.channelTitle}
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {result && (
          <>
            {/* Reference Channel Overview & Metrics */}
            <section className="rounded-2xl border border-white/10 bg-[#12151F] p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  {result.channel.avatarUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={result.channel.avatarUrl}
                      alt={result.channel.title}
                      className="h-14 w-14 rounded-full border border-[#E2BE78]/50 object-cover"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-white">{result.channel.title}</h2>
                      <span className="rounded-full bg-[#E2BE78]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#E2BE78]">
                        {result.channel.subscriberText}
                      </span>
                      {result.aiEnhanced && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                          AI-Synthesized Blueprint
                        </span>
                      )}
                    </div>
                    <p className="mt-1 max-w-2xl text-xs text-[#9AA2B6] line-clamp-2">
                      {result.channel.description || result.channel.url}
                    </p>
                  </div>
                </div>
                <a
                  href={result.channel.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#D6DAE6] hover:border-[#E2BE78]/50"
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
                  <div key={stat.label} className="rounded-xl border border-white/8 bg-[#0C0E15] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8C94A8]">
                      {stat.label}
                    </div>
                    <div className="mt-1 text-base font-bold text-white">{stat.val}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {result.metrics.dominantArchetypes.map((a) => (
                  <span key={a} className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                    {a}
                  </span>
                ))}
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-[#C6CCE0]">
                  Questions: {result.metrics.questionTitlePct}%
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-[#C6CCE0]">
                  Colons/Splits: {result.metrics.colonTitlePct}%
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-[#C6CCE0]">
                  Numbers: {result.metrics.numberTitlePct}%
                </span>
                {result.metrics.preferredDays.length > 0 && (
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-[11px] text-sky-300">
                    Best Days: {result.metrics.preferredDays.join(", ")}
                  </span>
                )}
              </div>

              {/* Top Performing Outlier Videos */}
              {result.topOutliers.length > 0 && (
                <div className="mt-6">
                  <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E2BE78]">
                    <Flame className="h-3.5 w-3.5" /> Top Performing Reference Videos
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {result.topOutliers.map((v) => (
                      <a
                        key={v.videoId}
                        href={v.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group overflow-hidden rounded-xl border border-white/10 bg-[#0C0E15] transition hover:border-[#E2BE78]/60"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={v.thumbnailUrl}
                          alt={v.title}
                          className="aspect-video w-full object-cover transition group-hover:scale-[1.03]"
                        />
                        <div className="p-2.5">
                          <div className="line-clamp-2 text-xs font-semibold text-white">{v.title}</div>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#9AA2B6]">
                            <span>{v.views.toLocaleString()} views</span>
                            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px]">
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
                <div className="rounded-2xl border border-white/10 bg-[#12151F] p-5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E2BE78]">
                    <Wand2 className="h-3.5 w-3.5" /> Modeled Hook Formulas &amp; Pacing Structure
                  </div>
                  <div className="mt-3 space-y-2">
                    {result.blueprint.hookTemplates.map((h, i) => (
                      <div key={i} className="rounded-lg border border-white/8 bg-[#0C0E15] px-3 py-2 text-xs text-[#E6E9F2]">
                        {h}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 space-y-2">
                    {result.blueprint.pacingStructure.map((p, i) => (
                      <div key={i} className="flex gap-3 rounded-lg border border-white/8 bg-[#0C0E15] p-2.5 text-xs">
                        <span className="shrink-0 rounded bg-[#E2BE78]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#E2BE78]">
                          {p.window}
                        </span>
                        <div>
                          <div className="font-semibold text-white">{p.segment}</div>
                          <div className="text-[11px] text-[#9AA2B6]">{p.tactic}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#12151F] p-5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-300">
                    <Palette className="h-3.5 w-3.5" /> Thumbnail Playbook &amp; GPU Model Combo
                  </div>
                  <div className="mt-2 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200">
                    Recommended Pipeline: {result.blueprint.recommendedWorkflow}
                  </div>
                  <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs text-[#C6CCE0]">
                    {result.blueprint.thumbnailPlaybook.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#12151F] p-5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-300">
                    <Video className="h-3.5 w-3.5" /> 5 Original Launch Video Concepts
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {result.blueprint.launchVideoIdeas.map((idea, i) => (
                      <div key={i} className="rounded-xl border border-white/8 bg-[#0C0E15] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">{idea.title}</span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            {idea.format}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#C6CCE0]">
                          <strong className="text-[#E2BE78]">Hook:</strong> {idea.hook}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#9AA2B6]">
                          <strong>Visuals:</strong> {idea.visualDirection}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Step 3: 1-Click New Channel Setup Form (Pre-Filled!) */}
              <div className="lg:col-span-6">
                <div className="sticky top-24 rounded-2xl border border-[#E2BE78]/40 bg-[#12151F] p-6 shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E2BE78]">
                        <Rocket className="h-3.5 w-3.5" /> Step 2 · Launch New Channel With Modeled Style
                      </div>
                      <p className="mt-1 text-xs text-[#9AA2B6]">
                        Auto-filled from {result.channel.title}&apos;s style DNA. Customize anything below, then click Create Channel Workspace to sync straight to Cloud Studio!
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#C6CCE0]">New Channel / Brand Name</label>
                        <input
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#C6CCE0]">Workspace Slug ID</label>
                        <input
                          value={form.id}
                          onChange={(e) => setForm({ ...form, id: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#C6CCE0]">Niche / Archetype</label>
                        <input
                          value={form.niche}
                          onChange={(e) => setForm({ ...form, niche: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#C6CCE0]">YouTube Handle (Optional)</label>
                        <input
                          value={form.youtubeHandle}
                          onChange={(e) => setForm({ ...form, youtubeHandle: e.target.value })}
                          placeholder="@YourNewChannel"
                          className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#C6CCE0]">Channel Tagline</label>
                      <input
                        value={form.tagline}
                        onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#E2BE78]">
                        Visual Style Bible (Auto-Enforced on FLUX / Z-Image / MiniMax-H3 / LTX)
                      </label>
                      <textarea
                        rows={4}
                        value={form.visualBible}
                        onChange={(e) => setForm({ ...form, visualBible: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E2BE78]/30 bg-[#0A0C12] px-3 py-2 text-xs leading-relaxed text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#C6CCE0]">Narration Tone &amp; Voice Pacing</label>
                      <textarea
                        rows={2}
                        value={form.tone}
                        onChange={(e) => setForm({ ...form, tone: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#C6CCE0]">YouTube Description Footer Template</label>
                      <textarea
                        rows={3}
                        value={form.footerTemplate}
                        onChange={(e) => setForm({ ...form, footerTemplate: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-[#0A0C12] px-3 py-2 text-xs text-white"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={createChannelWorkspace}
                      disabled={creating}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E2BE78] py-3 text-xs font-bold text-[#0B0C10] shadow-lg transition hover:bg-[#F0D190] disabled:opacity-60"
                    >
                      <Film className="h-4 w-4" />
                      {creating ? "Creating Channel Workspace..." : "🚀 Create New Channel Workspace in Studio"}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
