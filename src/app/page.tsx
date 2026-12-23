"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Film,
  Loader2,
  Music,
  Plug,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { ProviderSettingsModal } from "@/components/settings/ProviderSettingsModal";
import { ColabBadge } from "@/components/ui/ColabBadge";
import { GpuWorkersBadge } from "@/components/ui/GpuWorkersBadge";
import { MovieTimeCrest, ThemeToggle } from "@/components/ui/StudioBrand";
import { StudioAppSidebar } from "@/components/ui/StudioAppSidebar";
import { StudioVisualMedia } from "@/components/ui/StudioVisualCard";
import {
  STUDIO_CONTENT_TYPES,
  STUDIO_PLACES,
} from "@/lib/studio-visual-atlas";
import { StudioUpdateButton } from "@/components/ui/StudioUpdateButton";
import { mediaUrl } from "@/lib/media-url";
import type {
  AnalyzedCharacterProfile,
  BookAnalysisResult,
} from "@/app/api/projects/analyze-book/route";
import { CHANNEL_ARCHETYPES, type ChannelArchetype } from "@/lib/channel-blueprints";
import type { AspectRatio, DivisionMode, Project } from "@/lib/types";

const SAMPLE_BOOK = `# Chapter 1: The Glass Observatory

Rain lashed the arched windows of the Grand Observatory as Elena Vance wiped condensation from the brass astrolabe. Below the cliffside spire, the Old Harbor District flickered beneath sodium streetlamps and rolling sea mist.

"It is aligned," Elena whispered. Beside her, Marcus Thorne lowered his weathered leather satchel onto the stone table, his eyes fixed on the cobalt glass inlay glowing faintly in the dark.

"If the Archivist finds out you translated the third folio," Marcus said, "they will seal the harbor before dawn."

# Chapter 2: Echoes in the Harbor

Fog swallowed the cobblestones as Elena and Marcus descended the iron steps toward Pier Nine. Every shadow between the warehouses seemed to breathe.

Marcus gripped the brass astrolabe tightly inside his coat. "Listen. Footsteps behind us."

Elena turned toward the distant lighthouse beam slicing through the mist. "Then we stop running and open the vault tonight."`;

export default function DashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [channelTitleDraft, setChannelTitleDraft] = useState("");
  const [launchingArchetypeId, setLaunchingArchetypeId] = useState<string | null>(null);

  // Upload & AI Analyze flow
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState<{
    percent: number;
    step: string;
    detail: string;
    history: string[];
  }>({ percent: 0, step: "", detail: "", history: [] });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<BookAnalysisResult | null>(null);
  const [autoGenerateBible, setAutoGenerateBible] = useState(true);
  const [divisionMode, setDivisionMode] = useState<DivisionMode>("one_per_chapter");
  const [enableThemeIntro, setEnableThemeIntro] = useState(true);
  const [enableChapterCutOvers, setEnableChapterCutOvers] = useState(true);
  const [enableThemeOutro, setEnableThemeOutro] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  // Blank project drawer
  const [showManual, setShowManual] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualAuthor, setManualAuthor] = useState("");
  const [manualAspect, setManualAspect] = useState<AspectRatio>("16:9");
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) setDeleteTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteTarget, deleting]);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data.projects || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const streamAnalysis = async (res: Response) => {
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Analysis failed");
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line) as {
          type: "progress" | "complete" | "error";
          percent?: number;
          step?: string;
          detail?: string;
          analysis?: BookAnalysisResult;
          error?: string;
        };
        if (msg.type === "progress") {
          setProgress((prev) => ({
            percent: msg.percent ?? prev.percent,
            step: msg.step || prev.step,
            detail: msg.detail || prev.detail,
            history:
              msg.step && prev.history[prev.history.length - 1] !== msg.step
                ? [...prev.history, msg.step]
                : prev.history,
          }));
        } else if (msg.type === "complete" && msg.analysis) {
          setAnalysis(msg.analysis);
        } else if (msg.type === "error") {
          throw new Error(msg.error || "Analysis failed");
        }
      }
    }
  };

  const analyzeFile = async (file: File) => {
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    setProgress({
      percent: 4,
      step: "Uploading manuscript",
      detail: `Reading ${file.name}...`,
      history: [],
    });
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/projects/analyze-book?stream=1", {
        method: "POST",
        body: form,
      });
      await streamAnalysis(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze book");
    } finally {
      setAnalyzing(false);
    }
  };

  const analyzeSample = async () => {
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    setProgress({
      percent: 4,
      step: "Loading sample novel",
      detail: "Preparing The Glass Observatory...",
      history: [],
    });
    try {
      const res = await fetch("/api/projects/analyze-book?stream=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "The Glass Observatory",
          author: "Clara Vance",
          text: SAMPLE_BOOK,
        }),
      });
      await streamAnalysis(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze sample");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCreateFromAnalysis = async () => {
    if (!analysis) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/projects/from-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: analysis.title,
          author: analysis.author,
          genre: analysis.genre,
          logline: analysis.logline,
          aspectRatio: analysis.aspectRatio,
          visualStyleGuide: analysis.visualStyleGuide,
          seriesPackaging: {
            divisionMode,
            runtimeMode: "fit_all",
            enableThemeIntro,
            enableChapterCutOvers,
            enableThemeOutro,
          },
          castProfiles: analysis.castProfiles,
          chapters: analysis.chapters,
          autoGenerateBible,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create project");
      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
      setCreating(false);
    }
  };

  const handleLaunchChannel = async (arch: ChannelArchetype) => {
    setLaunchingArchetypeId(arch.id);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: channelTitleDraft.trim() || arch.sampleTitle,
          genre: arch.genre,
          logline: arch.tagline,
          aspectRatio: arch.aspectRatio,
          visualStyleGuide: arch.visualStyleGuide,
          initialStage: arch.recommendedStage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed creating channel");
      router.push(`/projects/${data.project.id}?stage=${arch.recommendedStage}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed launching channel");
      setLaunchingArchetypeId(null);
    }
  };

  const handleManualCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: manualTitle.trim() || "Untitled Series",
          author: manualAuthor.trim(),
          aspectRatio: manualAspect,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(`/projects/${data.project.id}`);
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/projects/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await loadProjects();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <StudioAppSidebar
      activeNav="home"
      projects={projects}
      onOpenSettings={() => setSettingsOpen(true)}
      onNewBlankProject={() => setShowManual((v) => !v)}
    >
      <div className="min-h-screen bg-[#F6F5F1] text-[#161614]">
      {/* Quiet Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E2DA] bg-[#F6F5F1]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <MovieTimeCrest size={30} />
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-lg font-normal tracking-tight text-[#161614]">
                MovieTime Studio
              </span>
              <span className="hidden text-xs text-[#8A877E] sm:inline">
                / Book-to-Series Atelier
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/channel-analyzer"
              className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] transition hover:border-[#C84B31] hover:bg-[#FAF6EE]"
            >
              <TrendingUp className="h-3.5 w-3.5 text-[#C84B31]" />
              Channel Analyzer
            </Link>
            <Link
              href="/fleet"
              className="flex items-center gap-1.5 rounded-md border border-[#C84B31]/35 bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] transition hover:border-[#C84B31] hover:bg-[#C84B31] hover:text-white"
            >
              <Zap className="h-3.5 w-3.5" />
              GPU Fleet
            </Link>
            <ColabBadge />
            <GpuWorkersBadge />
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] transition hover:border-[#CBC7BC]"
            >
              Blank Project
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] transition hover:border-[#CBC7BC]"
            >
              <Plug className="h-3.5 w-3.5 text-[#C84B31]" />
              Models
            </button>
            <Link
              href="/login"
              className="rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] transition hover:border-[#CBC7BC] hover:text-[#161614]"
              title="Cloud Studio Access & Node Pairing"
            >
              Cloud Access
            </Link>
            <StudioUpdateButton />
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-6 py-12">
        {/* Editorial Intro + Book Upload & AI Analysis */}
        <section className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <h1 className="font-editorial text-4xl font-normal tracking-tight text-[#161614]">
              Turn a manuscript into a film series.
            </h1>
            <p className="text-sm leading-relaxed text-[#5E5C55]">
              Upload any book to have AI analyze its chapters, cast, tone, and visual language—then create a structured series project ready for storyboarding and editing.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-3 text-xs text-[#9E2A1C]">
              {error}
            </div>
          )}

          {/* Dropzone OR AI Analysis Review Sheet */}
          {!analysis ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) analyzeFile(file);
              }}
              className={`rounded-xl border bg-white p-10 transition ${
                isDragging
                  ? "border-[#C84B31] bg-[#FDF8F6]"
                  : "border-[#E5E2DA]"
              }`}
            >
              <div className="mx-auto flex max-w-lg flex-col items-center text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#E5E2DA] bg-[#FAF9F6] text-[#161614]">
                  {analyzing ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#C84B31]" />
                  ) : (
                    <Upload className="h-5 w-5" />
                  )}
                </div>

                <h2 className="text-base font-semibold text-[#161614]">
                  {analyzing
                    ? progress.step || "Analyzing book..."
                    : "Upload a book for AI analysis"}
                </h2>
                <p className="mt-1 text-xs text-[#5E5C55]">
                  {analyzing
                    ? progress.detail
                    : "Drag and drop EPUB, PDF, DOCX, TXT, or Markdown here."}
                </p>

                {analyzing ? (
                  <div className="mt-6 w-full max-w-md space-y-3 text-left">
                    <div className="flex items-center justify-between font-mono text-[11px] text-[#5E5C55]">
                      <span>{progress.step}</span>
                      <span className="font-semibold text-[#161614]">
                        {progress.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECE9E2]">
                      <div
                        style={{ width: `${Math.max(4, progress.percent)}%` }}
                        className="h-full rounded-full bg-[#C84B31] transition-all duration-300"
                      />
                    </div>
                    {progress.history.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {progress.history.map((st, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 text-[11px] text-[#5E5C55]"
                          >
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span>{st}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <label className="cursor-pointer rounded-md bg-[#161614] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#2E2E2B]">
                      Choose Book File
                      <input
                        type="file"
                        accept=".epub,.pdf,.docx,.txt,.md,.markdown"
                        className="hidden"
                        disabled={analyzing}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) analyzeFile(file);
                        }}
                      />
                    </label>
                    <button
                      onClick={analyzeSample}
                      disabled={analyzing}
                      className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2 text-xs font-medium text-[#161614] transition hover:border-[#CBC7BC] disabled:opacity-50"
                    >
                      Analyze Sample Novel
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* AI Book Analysis Review Card */
            <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2DA] bg-[#FAF9F6] px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-[#C84B31]" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                    AI Book Analysis Ready
                  </span>
                  <span className="font-mono text-[11px] text-[#8A877E]">
                    · {analysis.chapterCount} chapters ·{" "}
                    {analysis.totalWords.toLocaleString()} words ·{" "}
                    {analysis.recommendedEpisodes} suggested episodes
                  </span>
                </div>
                <button
                  onClick={() => setAnalysis(null)}
                  className="flex items-center gap-1 text-xs text-[#5E5C55] hover:text-[#161614]"
                >
                  <X className="h-3.5 w-3.5" />
                  Upload Another
                </button>
              </div>

              <div className="grid gap-8 p-6 lg:grid-cols-12">
                {/* Editable Metadata */}
                <div className="space-y-4 lg:col-span-7">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                        Series Title
                      </label>
                      <input
                        type="text"
                        value={analysis.title}
                        onChange={(e) =>
                          setAnalysis({ ...analysis, title: e.target.value })
                        }
                        className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-sm font-medium text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                        Author
                      </label>
                      <input
                        type="text"
                        value={analysis.author}
                        onChange={(e) =>
                          setAnalysis({ ...analysis, author: e.target.value })
                        }
                        placeholder="Author name"
                        className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-sm text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                        Detected Genre
                      </label>
                      <input
                        type="text"
                        value={analysis.genre}
                        onChange={(e) =>
                          setAnalysis({ ...analysis, genre: e.target.value })
                        }
                        className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                        Recommended Aspect Ratio
                      </label>
                      <select
                        value={analysis.aspectRatio}
                        onChange={(e) =>
                          setAnalysis({
                            ...analysis,
                            aspectRatio: e.target.value as AspectRatio,
                          })
                        }
                        className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                      >
                        <option value="16:9">16:9 Widescreen</option>
                        <option value="2.39:1">2.39:1 Anamorphic Scope</option>
                        <option value="9:16">9:16 Vertical</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                      Series Logline
                    </label>
                    <textarea
                      rows={3}
                      value={analysis.logline}
                      onChange={(e) =>
                        setAnalysis({ ...analysis, logline: e.target.value })
                      }
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-4 text-xs">
                    <div className="mb-1.5 font-semibold text-[#161614]">
                      Suggested Visual Direction
                    </div>
                    <div className="space-y-1 text-[#5E5C55]">
                      <div>
                        <strong className="text-[#161614]">Camera:</strong>{" "}
                        {analysis.visualStyleGuide.cinematography}
                      </div>
                      <div>
                        <strong className="text-[#161614]">Palette:</strong>{" "}
                        {analysis.visualStyleGuide.colorPalette}
                      </div>
                      <div>
                        <strong className="text-[#161614]">Lighting:</strong>{" "}
                        {analysis.visualStyleGuide.lightingStyle}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Detected Cast, Chapters & Create CTA */}
                <div className="flex flex-col justify-between space-y-5 border-t border-[#ECE9E2] pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                  <div className="space-y-4">
                    <div>
                      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                        Parsed Chapters ({analysis.chapters.length})
                      </div>
                      <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                        {analysis.chapters.map((ch, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between border-b border-[#F0EEE8] py-1.5 text-xs"
                          >
                            <span className="truncate pr-3 text-[#161614]">
                              {ch.title}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-[#8A877E]">
                              {ch.wordCount.toLocaleString()}w
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {analysis.themes?.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                          Themes
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {analysis.themes.map((t) => (
                            <span
                              key={t}
                              className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#5E5C55]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 border-t border-[#ECE9E2] pt-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                        Movie Structure (Full Runtime · Fit All Content)
                      </label>
                      <select
                        value={divisionMode}
                        onChange={(e) =>
                          setDivisionMode(e.target.value as DivisionMode)
                        }
                        className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
                      >
                        <option value="one_per_chapter">
                          Divide by Chapters (1 Film per Chapter · {analysis.chapterCount} parts)
                        </option>
                        <option value="story_arcs">
                          Multi-Chapter Feature Arcs (with Chapter Cut-Overs)
                        </option>
                        <option value="single_feature">
                          Full Unabridged Feature Film (with Chapter Cut-Overs)
                        </option>
                      </select>
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs text-[#5E5C55]">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={enableThemeIntro}
                          onChange={(e) => setEnableThemeIntro(e.target.checked)}
                          className="accent-[#161614]"
                        />
                        Theme Intro
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={enableChapterCutOvers}
                          onChange={(e) =>
                            setEnableChapterCutOvers(e.target.checked)
                          }
                          className="accent-[#161614]"
                        />
                        Chapter Cut-Overs
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={enableThemeOutro}
                          onChange={(e) => setEnableThemeOutro(e.target.checked)}
                          className="accent-[#161614]"
                        />
                        Theme Outro
                      </label>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#5E5C55]">
                      <input
                        type="checkbox"
                        checked={autoGenerateBible}
                        onChange={(e) => setAutoGenerateBible(e.target.checked)}
                        className="accent-[#161614]"
                      />
                      Immediately draft Series Bible &amp; Episode scripts
                    </label>
                    <button
                      onClick={handleCreateFromAnalysis}
                      disabled={creating}
                      className="flex w-full items-center justify-center gap-2 rounded-md bg-[#161614] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2E2E2B] disabled:opacity-50"
                    >
                      {creating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Creating Project...
                        </>
                      ) : (
                        <>
                          <Check className="h-4 w-4" />
                          Create Project with {analysis.castProfiles.length} Cast Profiles
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Per-Character Cast Breakdown (How they Look, Act & Talk) */}
              <div className="border-t border-[#E5E2DA] bg-[#FAF9F6] px-6 py-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#161614]">
                      Cast Breakdown — Look · Act · Talk ({analysis.castProfiles.length})
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5E5C55]">
                      Every character profile below is saved straight into your Continuity Bible when the project is created.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      const next: AnalyzedCharacterProfile = {
                        name: "New Character",
                        role: "Supporting",
                        looks: "",
                        acts: "",
                        talks: "",
                        wardrobe: "",
                        voiceId: "Kore",
                      };
                      setAnalysis({
                        ...analysis,
                        castProfiles: [...analysis.castProfiles, next],
                      });
                    }}
                    className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Character
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {analysis.castProfiles.map((char, idx) => {
                    const updateChar = (patch: Partial<AnalyzedCharacterProfile>) => {
                      const next = analysis.castProfiles.map((c, i) =>
                        i === idx ? { ...c, ...patch } : c
                      );
                      setAnalysis({ ...analysis, castProfiles: next });
                    };
                    return (
                      <div
                        key={idx}
                        className="overflow-hidden rounded-lg border border-[#E5E2DA] bg-white"
                      >
                        {char.previewImage && (
                          <div className="aspect-video w-full bg-[#161614]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={mediaUrl(char.previewImage)}
                              alt={char.name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <div className="space-y-3 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={char.name}
                            onChange={(e) => updateChar({ name: e.target.value })}
                            aria-label="Character name"
                            placeholder="Character name"
                            className="font-editorial flex-1 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-base text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                          />
                          <input
                            type="text"
                            value={char.role}
                            onChange={(e) => updateChar({ role: e.target.value })}
                            aria-label="Character role"
                            placeholder="Role"
                            className="w-28 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 text-xs text-[#5E5C55] focus:border-[#161614] focus:bg-white focus:outline-none"
                          />
                          <select
                            value={char.voiceId}
                            onChange={(e) => updateChar({ voiceId: e.target.value })}
                            className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 text-xs text-[#161614]"
                            title="TTS Voice Profile"
                          >
                            {["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Orus"].map(
                              (v) => (
                                <option key={v} value={v}>
                                  Voice: {v}
                                </option>
                              )
                            )}
                          </select>
                          <button
                            onClick={() =>
                              setAnalysis({
                                ...analysis,
                                castProfiles: analysis.castProfiles.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="rounded p-1 text-[#8A877E] hover:bg-[#FDF2F0] hover:text-[#C84B31]"
                            title="Remove character"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-[#5E5C55]">
                              How they look (Appearance &amp; Visual DNA)
                            </label>
                            <textarea
                              rows={2}
                              value={char.looks}
                              onChange={(e) => updateChar({ looks: e.target.value })}
                              className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-[#5E5C55]">
                              How they act (Mannerisms, Personality &amp; Drive)
                            </label>
                            <textarea
                              rows={2}
                              value={char.acts}
                              onChange={(e) => updateChar({ acts: e.target.value })}
                              className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-0.5 block text-[11px] font-medium text-[#5E5C55]">
                                How they talk (Voice &amp; Speech)
                              </label>
                              <textarea
                                rows={2}
                                value={char.talks}
                                onChange={(e) => updateChar({ talks: e.target.value })}
                                className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block text-[11px] font-medium text-[#5E5C55]">
                                Signature Wardrobe
                              </label>
                              <textarea
                                rows={2}
                                value={char.wardrobe}
                                onChange={(e) =>
                                  updateChar({ wardrobe: e.target.value })
                                }
                                className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Optional Compact Blank Project Form */}
          {showManual && (
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  Start a Blank Project
                </h3>
                <button
                  onClick={() => setShowManual(false)}
                  className="text-[#8A877E] hover:text-[#161614]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  aria-label="Project title"
                  placeholder="Project Title"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none sm:col-span-2"
                />
                <input
                  type="text"
                  aria-label="Author"
                  placeholder="Author (optional)"
                  value={manualAuthor}
                  onChange={(e) => setManualAuthor(e.target.value)}
                  className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
                />
                <div className="flex gap-2">
                  <select
                    value={manualAspect}
                    onChange={(e) =>
                      setManualAspect(e.target.value as AspectRatio)
                    }
                    className="flex-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
                  >
                    <option value="16:9">16:9</option>
                    <option value="2.39:1">2.39:1</option>
                    <option value="9:16">9:16</option>
                  </select>
                  <button
                    onClick={handleManualCreate}
                    disabled={creating}
                    className="flex items-center gap-1 rounded-md bg-[#161614] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E2E2B]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Launch a Channel by Format (RAVNIR Music Videos, Sagas, Loops, Docs & Shorts) */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 border-b border-[#E5E2DA] pb-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                <Music className="h-3.5 w-3.5 text-[#C84B31]" />
                Launch a Channel by Format (Music Videos, Sagas, Loops, Docs &amp; Shorts)
              </h2>
              <p className="mt-0.5 text-xs text-[#5E5C55]">
                Pick a proven YouTube archetype—like <strong className="text-[#161614]">RAVNIR-style dark folk &amp; battle music videos</strong>, ambient 3h world loops, or 9:16 hook shorts—with pre-tuned optics &amp; models.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="home-channel-title" className="sr-only">
                Optional custom channel title
              </label>
              <input
                id="home-channel-title"
                aria-label="New channel title"
                type="text"
                value={channelTitleDraft}
                onChange={(e) => setChannelTitleDraft(e.target.value)}
                placeholder="Optional channel name..."
                className="w-56 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs text-[#161614]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CHANNEL_ARCHETYPES.map((arch, idx) => (
              <div
                key={arch.id}
                className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-white transition hover:border-[#161614] ${
                  idx === 0 ? "border-[#C84B31]/50 ring-1 ring-[#C84B31]/15" : "border-[#E5E2DA]"
                }`}
              >
                <div>
                  <StudioVisualMedia
                    r2Key={arch.previewR2Key}
                    videoR2Key={arch.previewVideoR2Key}
                    motionClass={arch.motionClass || "mt-anim-push"}
                    alt={arch.name}
                    heightClass="h-28"
                    hudBadge={arch.category}
                    rightBadge={arch.aspectRatio}
                    hudKind={arch.category === "Music Video" ? "eq" : undefined}
                  />
                  <div className="space-y-1.5 p-4 pb-2">
                    <h3 className="font-editorial text-base leading-snug text-[#161614]">
                      {arch.name}
                    </h3>
                    <p className="text-[11px] font-medium text-[#5E5C55]">
                      Ref: {arch.referenceChannel}
                    </p>
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-[#5E5C55]">
                      {arch.tagline}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-[#F0EDE6] p-4 pt-2.5">
                  <div className="truncate font-mono text-[10px] text-[#5E5C55]">
                    {arch.modelStack.video}
                  </div>
                  <button
                    type="button"
                    disabled={launchingArchetypeId === arch.id}
                    onClick={() => handleLaunchChannel(arch)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50"
                  >
                    {launchingArchetypeId === arch.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                    Launch Channel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Visual Atlas: Production Types (8) & Iconic Places / Realms (9) */}
        <section className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DA] pb-2.5">
              <div>
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C84B31]" />
                  Production Types &amp; Studio Workflows (Hover Cards for Motion)
                </h2>
                <p className="mt-0.5 text-xs text-[#5E5C55]">
                  Every workflow format is previewed visually with live motion — jump directly into that stage on your active project.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {STUDIO_CONTENT_TYPES.map((ct) => {
                const targetProjId = projects[0]?.id;
                const destHref = targetProjId
                  ? `/projects/${targetProjId}?stage=${ct.localStage}`
                  : "#";
                return (
                  <Link
                    key={ct.id}
                    href={destHref}
                    className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E5E2DA] bg-white transition hover:border-[#C84B31]"
                  >
                    <div>
                      <StudioVisualMedia
                        r2Key={ct.r2Key}
                        videoR2Key={ct.videoR2Key}
                        motionClass={ct.motionClass}
                        alt={ct.name}
                        heightClass="h-28"
                        hudBadge={ct.badge}
                        rightBadge={ct.aspect}
                        hudKind={ct.hudKind}
                        accentHex={ct.accentHex}
                      />
                      <div className="p-3.5 space-y-1">
                        <h3 className="font-editorial text-sm font-semibold text-[#161614] group-hover:text-[#C84B31]">
                          {ct.name}
                        </h3>
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-[#5E5C55]">
                          {ct.tagline}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DA] pb-2.5">
              <div>
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  <Compass className="h-3.5 w-3.5 text-[#C84B31]" />
                  Iconic Places &amp; Realms of Arda ({STUDIO_PLACES.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#5E5C55]">
                  Each world location carries pre-tuned lens optics, color grade, and live camera animation — click to open directly in Cinema Studio.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-3">
              {STUDIO_PLACES.map((pl) => {
                const targetProjId = projects[0]?.id;
                const destHref = targetProjId
                  ? `/projects/${targetProjId}?stage=cinema_studio`
                  : "#";
                return (
                  <Link
                    key={pl.id}
                    href={destHref}
                    className="group overflow-hidden rounded-xl border border-[#E5E2DA] bg-white transition hover:border-[#C84B31]"
                  >
                    <StudioVisualMedia
                      r2Key={pl.r2Key}
                      videoR2Key={pl.videoR2Key}
                      motionClass={pl.motionClass}
                      alt={pl.name}
                      heightClass="h-32"
                      hudBadge={pl.era}
                      rightBadge={pl.recommendedLens}
                      accentHex={pl.accentHex}
                    />
                    <div className="p-3.5 space-y-1">
                      <h3 className="font-editorial text-sm font-semibold text-[#161614] group-hover:text-[#C84B31]">
                        {pl.name}
                      </h3>
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-[#5E5C55]">
                        {pl.tagline}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Projects Library */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E2DA] pb-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              <BookOpen className="h-3.5 w-3.5" />
              Studio Library ({projects.length})
            </h2>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#8A877E]">
              Loading projects...
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DAD6CC] bg-white/50 py-14 text-center text-xs text-[#8A877E]">
              No projects yet. Upload a book above to analyze and create your first series.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p, pIdx) => {
                const coverPlace = STUDIO_PLACES[pIdx % STUDIO_PLACES.length];
                return (
                <article
                  key={p.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E5E2DA] bg-white transition hover:border-[#161614]"
                >
                  <div>
                    <Link href={`/projects/${p.id}`} className="block">
                      <StudioVisualMedia
                        r2Key={coverPlace.r2Key}
                        videoR2Key={coverPlace.videoR2Key}
                        motionClass={coverPlace.motionClass}
                        alt={p.title}
                        heightClass="h-28"
                        hudBadge={p.stage}
                        rightBadge={p.aspectRatio}
                      />
                    </Link>
                    <div className="p-5 pb-2">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <Link
                        href={`/projects/${p.id}`}
                        className="font-editorial text-lg font-normal text-[#161614] hover:text-[#C84B31] focus-visible:outline-2 focus-visible:outline-[#C84B31]"
                      >
                        {p.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        aria-label={`Delete ${p.title}`}
                        className="rounded p-1 text-[#8A877E] opacity-70 transition hover:bg-[#FDF2F0] hover:text-[#C84B31] group-hover:opacity-100"
                        title="Delete project"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[#8A877E]">
                      {p.author || "Unknown Author"} · {p.genre}
                    </p>
                    {p.logline && (
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#5E5C55]">
                        {p.logline}
                      </p>
                    )}
                    {/* Direct Stage Deep Links */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(
                        [
                          ["showdown", "Showdown"],
                          ["timeline", "Editor"],
                          ["production", "Production"],
                          ["release", "Release"],
                        ] as const
                      ).map(([st, lbl]) => (
                        <Link
                          key={st}
                          href={`/projects/${p.id}?stage=${st}`}
                          className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-0.5 text-[10px] font-medium text-[#5E5C55] transition hover:border-[#C84B31] hover:text-[#C84B31]"
                        >
                          {lbl}
                        </Link>
                      ))}
                    </div>
                    </div>
                  </div>

                  <div className="mx-5 mt-2 mb-4 flex items-center justify-between border-t border-[#F0EEE8] pt-3 font-mono text-[11px] text-[#8A877E]">
                    <span className="uppercase text-[#161614]">
                      {p.stage} · {p.aspectRatio}
                    </span>
                    <Link
                      href={`/projects/${p.id}`}
                      className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[#C84B31] hover:underline"
                    >
                      Open Studio <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Dismiss delete project confirmation"
            onClick={() => !deleting && setDeleteTarget(null)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete project"
            className="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-5 py-3.5">
              <div className="text-sm font-semibold text-[#161614]">Delete Studio Project?</div>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                aria-label="Close delete confirmation"
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 p-5 text-xs text-[#5E5C55]">
              <p>
                This will permanently remove{" "}
                <strong className="text-[#161614]">{deleteTarget.title}</strong> and its database records.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E5E2DA] bg-[#FAF9F6] px-5 py-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="rounded-md bg-[#9E2A1C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#7F2015] disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete Project"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProviderSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
    </StudioAppSidebar>
  );
}
