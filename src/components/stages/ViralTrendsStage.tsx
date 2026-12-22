"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Aperture,
  Bot,
  Check,
  Copy,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { StudioVisualMedia } from "@/components/ui/StudioVisualCard";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";
import type {
  TrendModality,
  ViralTrendTemplate,
} from "@/lib/viral-trends";

interface TrendCategoryItem {
  id: string;
  label: string;
  description: string;
}

interface CastCharItem {
  id: string;
  name: string;
  role: string;
  promptDna: string;
}

interface TrendHistoryItem {
  id: string;
  trendId: string;
  trendName: string;
  outputMode: string;
  aspectRatio: string;
  modelId: string;
  hookOverlay?: string;
  prompt?: string;
  outputPath?: string;
  mediaKind?: string;
  status: string;
  error?: string;
  createdAt: string;
}

interface Props {
  bundle: ProjectBundle;
  onNavigateStage: (stage: StudioStage) => void;
}

export function ViralTrendsStage({ bundle, onNavigateStage }: Props) {
  const [categories, setCategories] = useState<TrendCategoryItem[]>([]);
  const [trends, setTrends] = useState<ViralTrendTemplate[]>([]);
  const [castChars, setCastChars] = useState<CastCharItem[]>([]);
  const [history, setHistory] = useState<TrendHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [catFilter, setCatFilter] = useState("all");
  const [modFilter, setModFilter] = useState<"all" | "image" | "video">("all");
  const [search, setSearch] = useState("");

  const [selectedId, setSelectedId] = useState("");
  const [slotValues, setSlotValues] = useState<Record<string, string>>({});
  const [castId, setCastId] = useState("");
  const [outputMode, setOutputMode] = useState<"image" | "video">("video");
  const [aspectRatio, setAspectRatio] = useState("9:16");
  const [renderTarget, setRenderTarget] = useState<"mac_mlx" | "rtx_3090" | "cloud_pro">("mac_mlx");
  const [promptEdit, setPromptEdit] = useState("");
  const [copiedHook, setCopiedHook] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [promptBackend, setPromptBackend] = useState<"codex" | "deepseek" | "deepseek_r1" | "auto">("codex");
  const [enhancingPrompt, setEnhancingPrompt] = useState(false);

  const [showClone, setShowClone] = useState(false);
  const [cloneUrl, setCloneUrl] = useState("");
  const [cloneTitle, setCloneTitle] = useState("");
  const [cloneMod, setCloneMod] = useState<TrendModality>("combo");
  const [cloneDesc, setCloneDesc] = useState("");

  const loadTrends = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/trends?projectId=${encodeURIComponent(bundle.project.id)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data.ok) {
        setCategories(data.categories || []);
        setTrends(data.trends || []);
        setCastChars(data.castCharacters || []);
        setHistory(data.recentGenerations || []);
        if (!selectedId && (data.trends || []).length > 0) {
          const first = data.trends[0] as ViralTrendTemplate;
          setSelectedId(first.id);
          const initSlots: Record<string, string> = {};
          first.slots.forEach((s) => {
            initSlots[s.key] = s.defaultValue;
          });
          setSlotValues(initSlots);
          setOutputMode(first.modality === "image" ? "image" : "video");
          setAspectRatio(first.defaultAspect);
        }
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [bundle.project.id, selectedId]);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  const selectedTrend = useMemo(
    () => trends.find((t) => t.id === selectedId) || trends[0] || null,
    [trends, selectedId]
  );

  const handleSelectTrend = (t: ViralTrendTemplate) => {
    setSelectedId(t.id);
    const nextSlots: Record<string, string> = {};
    t.slots.forEach((s) => {
      nextSlots[s.key] = s.defaultValue;
    });
    setSlotValues(nextSlots);
    setOutputMode(t.modality === "image" ? "image" : "video");
    setAspectRatio(t.defaultAspect);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const { compiledPromptPreview, compiledHookPreview } = useMemo(() => {
    if (!selectedTrend) return { compiledPromptPreview: "", compiledHookPreview: "" };
    const fill = (tpl: string) =>
      tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => {
        const raw = (slotValues[k] || "").trim();
        if (raw) return raw;
        return selectedTrend.slots.find((s) => s.key === k)?.defaultValue || "";
      });
    let prompt = fill(selectedTrend.promptTemplate);
    const ch = castChars.find((c) => c.id === castId);
    if (ch) {
      prompt = `Featuring recurring character likeness: ${ch.name}${ch.promptDna ? ` (${ch.promptDna})` : ""}. ${prompt}`;
    }
    if (outputMode === "video" && selectedTrend.motionPromptAddon) {
      prompt = `${prompt} Camera & Motion: ${selectedTrend.motionPromptAddon}`;
    }
    return {
      compiledPromptPreview: prompt,
      compiledHookPreview: fill(selectedTrend.hookOverlayTemplate),
    };
  }, [selectedTrend, slotValues, castId, castChars, outputMode]);

  useEffect(() => {
    setPromptEdit(compiledPromptPreview);
  }, [compiledPromptPreview]);

  const filteredTrends = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trends.filter((t) => {
      if (catFilter === "peaking" && t.lifecycle !== "peaking") return false;
      if (catFilter === "custom" && !t.isCustom) return false;
      if (catFilter !== "all" && catFilter !== "peaking" && catFilter !== "custom" && t.category !== catFilter)
        return false;
      if (modFilter === "image" && t.modality === "video") return false;
      if (modFilter === "video" && t.modality === "image") return false;
      if (q && !`${t.name} ${t.tagline} ${t.badge}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [trends, catFilter, modFilter, search]);

  const handleGenerate = async () => {
    if (!selectedTrend) return;
    setGenerating(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const ch = castChars.find((c) => c.id === castId);
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: bundle.project.id,
          action: "generate",
          trendId: selectedTrend.id,
          slotValues,
          outputMode,
          aspectRatio,
          renderTarget,
          characterName: ch?.name || "",
          characterCue: ch?.promptDna || "",
          promptOverride: promptEdit,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || data.result?.error || "Generation failed");
      }
      setStatusMsg(`Rendered "${selectedTrend.name}" cleanly (${data.result?.modelId})!`);
      if (data.history) setHistory(data.history);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  };

  const handleEnhanceTrendPrompt = async () => {
    if (!selectedTrend || enhancingPrompt) return;
    setEnhancingPrompt(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/prompt-enhancer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: promptEdit || selectedTrend.tagline,
          mode: "sfw",
          backend: promptBackend,
          targetArchitecture:
            outputMode === "image"
              ? selectedTrend.recommendedImageModel
              : selectedTrend.recommendedVideoModel,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Prompt enhance failed");
      if (d.positivePrompt) setPromptEdit(d.positivePrompt);
      setStatusMsg(`Polished trend prompt via ${d.backendUsed} (${d.modelUsed})${d.note ? ` · ${d.note}` : ""}`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setEnhancingPrompt(false);
    }
  };

  const handleCloneTrend = async () => {
    if (!cloneDesc.trim()) return setErrorMsg("Describe what happens in the trend first.");
    setErrorMsg(null);
    const res = await fetch("/api/trends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: bundle.project.id,
        action: "clone_trend",
        referenceUrl: cloneUrl,
        title: cloneTitle || "Custom Cloned Viral Trend",
        modality: cloneMod,
        description: cloneDesc,
      }),
    });
    const data = await res.json();
    if (!data.ok) {
      setErrorMsg(data.error || "Could not clone trend.");
      return;
    }
    setShowClone(false);
    setCloneDesc("");
    setCloneTitle("");
    setCloneUrl("");
    await loadTrends();
    if (data.trend) handleSelectTrend(data.trend);
    setStatusMsg(`Saved reusable trend "${data.trend?.name}"!`);
  };

  const handleDeleteCustom = async (trendId: string) => {
    await fetch("/api/trends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: bundle.project.id, action: "delete_custom", trendId }),
    });
    await loadTrends();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E4E0D6] dark:border-white/10 bg-white dark:bg-[#18202C] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C24127]/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C24127] dark:text-[#F2C36B]">
              <TrendingUp className="h-3.5 w-3.5" /> Viral Trends · 1-Click Style Studio
            </span>
            <h1 className="mt-2 font-editorial text-2xl font-medium text-[#141311] dark:text-[#F4F7FB]">
              Generate Viral Image &amp; Video Trends in 1 Click
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-[#3D3A34] dark:text-[#C6D0E0]">
              Pick any peaking TikTok, Reels, or Shorts format (Action Figure Box, Painterly Anime, Cosmic Earth-Zoom,
              Bullet-Time, Y2K Flash, Talking Pet, Jumbotron), swap your character or idea into 2–3 guided slots, and
              render via Mac M5 Max MLX ($0), RTX 3090 ($0), or Frontier Cloud APIs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowClone((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C24127] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A6331C]"
          >
            <Plus className="h-4 w-4" /> Clone New Trend from URL
          </button>
        </div>

        {showClone && (
          <div className="mt-4 rounded-xl border border-[#C24127]/30 bg-[#FAF9F5] dark:bg-[#1F2938] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Clone Any Reference Trend into a Reusable Template</strong>
              <button type="button" onClick={() => setShowClone(false)} className="text-xs text-[#5C574F] hover:text-[#141311]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Reference URL (Optional)</label>
                <input
                  value={cloneUrl}
                  onChange={(e) => setCloneUrl(e.target.value)}
                  placeholder="https://tiktok.com/... or Shorts link"
                  className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Trend Style Name</label>
                <input
                  value={cloneTitle}
                  onChange={(e) => setCloneTitle(e.target.value)}
                  placeholder="e.g. Neon Rain Mirror Morph"
                  className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Format Type</label>
                <select
                  value={cloneMod}
                  onChange={(e) => setCloneMod(e.target.value as TrendModality)}
                  className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-sm"
                >
                  <option value="combo">Both Image + Video</option>
                  <option value="video">Video VFX</option>
                  <option value="image">Image Style</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Visual Formula / What Happens</label>
              <textarea
                rows={2}
                value={cloneDesc}
                onChange={(e) => setCloneDesc(e.target.value)}
                placeholder="Describe framing, lighting, camera move, and hook punch..."
                className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleCloneTrend}
              className="rounded-lg bg-[#C24127] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A6331C]"
            >
              Save Reusable 1-Click Trend
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const cnt =
                c.id === "all"
                  ? trends.length
                  : c.id === "peaking"
                    ? trends.filter((t) => t.lifecycle === "peaking").length
                    : c.id === "custom"
                      ? trends.filter((t) => t.isCustom).length
                      : trends.filter((t) => t.category === c.id).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                    catFilter === c.id
                      ? "bg-[#C24127] text-white border-transparent"
                      : "bg-[#F8F7F3] dark:bg-[#1F2938] text-[#3D3A34] dark:text-[#C6D0E0] border-[#D8D2C6] dark:border-white/15"
                  }`}
                >
                  <span>{c.label}</span>
                  <span className="font-mono text-[11px] opacity-80">{cnt}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-[#D8D2C6] dark:border-white/15 bg-[#F8F7F3] dark:bg-[#1F2938] p-0.5 text-xs">
              {(["all", "image", "video"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModFilter(m)}
                  className={`rounded-full px-3 py-1 font-semibold capitalize ${
                    modFilter === m ? "bg-[#C24127] text-white" : "text-[#5C574F] dark:text-[#C6D0E0]"
                  }`}
                >
                  {m === "all" ? "All" : m === "image" ? "Images" : "Video VFX"}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#5C574F]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search viral trends"
                placeholder="Search trends..."
                className="w-48 rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Interactive Grid + Sticky 1-Click Remix Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {loading ? (
            <div className="col-span-2 flex items-center gap-2 p-6 text-sm text-[#5C574F]">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading 18 viral trend templates...
            </div>
          ) : (
            filteredTrends.map((t) => {
              const active = selectedTrend?.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => handleSelectTrend(t)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectTrend(t);
                    }
                  }}
                  className={`relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? "border-[#C24127] bg-[#C24127]/10 ring-1 ring-[#C24127]"
                      : "border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#18202C] hover:border-[#B8AE9E]"
                  }`}
                >
                  <StudioVisualMedia
                    r2Key={t.previewR2Key}
                    videoR2Key={t.previewVideoR2Key}
                    motionClass={t.motionClass || "mt-anim-push"}
                    alt={t.name}
                    heightClass="h-28"
                    hudBadge={t.badge}
                    rightBadge={t.defaultAspect}
                    accentHex={t.accentHex}
                  />
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-editorial text-base font-semibold text-[#141311] dark:text-[#F4F7FB]">
                        {t.name}
                      </h3>
                      {t.isCustom && (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleDeleteCustom(t.id);
                          }}
                          title="Delete custom trend"
                          className="text-red-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#3D3A34] dark:text-[#C6D0E0] line-clamp-2">{t.tagline}</p>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-[#5C574F] dark:text-[#93A2BA]">
                      <span className="inline-flex items-center gap-1">
                        {t.modality === "image" ? <ImageIcon className="h-3 w-3" /> : <Video className="h-3 w-3" />}
                        {t.modality === "combo" ? "Image + Video" : t.modality === "image" ? "Image" : "Video VFX"}
                      </span>
                      <span>{t.platforms.slice(0, 3).join(" · ")}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky 1-Click Remix Panel */}
        {selectedTrend && (
          <aside className="lg:col-span-5 lg:sticky lg:top-6 rounded-2xl border border-[#B8AE9E] dark:border-[#F2C36B]/40 bg-white dark:bg-[#18202C] p-5 space-y-4 shadow-sm">
            <div>
              <div className="mb-3 overflow-hidden rounded-xl border border-[#D8D2C6] dark:border-white/15">
                <StudioVisualMedia
                  r2Key={selectedTrend.previewR2Key}
                  videoR2Key={selectedTrend.previewVideoR2Key}
                  motionClass={selectedTrend.motionClass || "mt-anim-push"}
                  alt={selectedTrend.name}
                  heightClass="h-36"
                  hudBadge="LIVE STYLE PREVIEW"
                  rightBadge={selectedTrend.defaultAspect}
                  accentHex={selectedTrend.accentHex}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-[#F2C36B]/20 px-2.5 py-0.5 font-mono font-semibold text-[#8A5E10] dark:text-[#F2C36B]">
                  {selectedTrend.badge}
                </span>
                <span className="text-[#5C574F] dark:text-[#93A2BA]">{selectedTrend.platforms.join(" · ")}</span>
              </div>
              <h2 className="mt-2 font-editorial text-xl font-semibold text-[#141311] dark:text-[#F4F7FB]">
                {selectedTrend.name}
              </h2>
              <div className="mt-2 rounded-lg border border-[#D8D2C6] dark:border-white/10 bg-[#F8F7F3] dark:bg-[#1F2938] p-2.5 text-xs text-[#3D3A34] dark:text-[#C6D0E0]">
                <strong>2-Second Hook Rule:</strong> {selectedTrend.hookRule2Sec}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Cast Character Lock (Optional)</label>
              <select
                value={castId}
                onChange={(e) => setCastId(e.target.value)}
                className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-sm"
              >
                <option value="">Custom Subject (Use Trend Fields Below)</option>
                {castChars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              {selectedTrend.slots.map((s) => (
                <div key={s.key}>
                  <label className="mb-1 block text-xs font-semibold">{s.label}</label>
                  <input
                    value={slotValues[s.key] ?? s.defaultValue}
                    onChange={(e) => setSlotValues((prev) => ({ ...prev, [s.key]: e.target.value }))}
                    placeholder={s.placeholder}
                    className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Output Mode</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOutputMode("image")}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold border ${
                      outputMode === "image"
                        ? "bg-[#C24127] text-white border-transparent"
                        : "bg-[#F8F7F3] dark:bg-[#1F2938] border-[#D8D2C6] dark:border-white/15"
                    }`}
                  >
                    Viral Image
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputMode("video")}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold border ${
                      outputMode === "video"
                        ? "bg-[#C24127] text-white border-transparent"
                        : "bg-[#F8F7F3] dark:bg-[#1F2938] border-[#D8D2C6] dark:border-white/15"
                    }`}
                  >
                    Viral Video
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Aspect Ratio</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                  className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs"
                >
                  <option value="9:16">9:16 Shorts / Reels</option>
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="1:1">1:1 Square Feed</option>
                  <option value="2.39:1">2.39:1 Anamorphic</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Execution Target</label>
              <select
                value={renderTarget}
                onChange={(e) => setRenderTarget(e.target.value as "mac_mlx" | "rtx_3090" | "cloud_pro")}
                className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs"
              >
                <option value="mac_mlx">MacBook M5 Max ($0 Local · LTX-2.3 MLX / Z-Image)</option>
                <option value="rtx_3090">Windows RTX 3090 ($0 Local · FLUX / LTX-CUDA)</option>
                <option value="cloud_pro">Cloud Frontier API ({outputMode === "image" ? selectedTrend.recommendedImageModel : selectedTrend.recommendedVideoModel})</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold">Compiled Trend Prompt (Editable)</label>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Trend AI Prompt Engine"
                    value={promptBackend}
                    onChange={(e) => setPromptBackend(e.target.value as typeof promptBackend)}
                    className="rounded-md border border-[#D8D2C6] dark:border-white/15 bg-[#F8F7F3] dark:bg-[#1F2938] px-2 py-1 text-[11px]"
                  >
                    <option value="codex">Codex</option>
                    <option value="deepseek">DeepSeek V3</option>
                    <option value="deepseek_r1">DeepSeek R1</option>
                    <option value="auto">Auto</option>
                  </select>
                  <button
                    type="button"
                    disabled={enhancingPrompt}
                    onClick={handleEnhanceTrendPrompt}
                    className="inline-flex items-center gap-1 rounded-md bg-[#141311] dark:bg-[#2b2925] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#C24127] disabled:opacity-50"
                  >
                    {enhancingPrompt ? <Loader2 className="h-3 w-3 animate-spin" /> : <Bot className="h-3 w-3" />}
                    Enhance
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                value={promptEdit}
                onChange={(e) => setPromptEdit(e.target.value)}
                className="w-full rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs leading-relaxed"
              />
            </div>

            <div className="rounded-lg border border-[#D8D2C6] dark:border-white/15 bg-[#F8F7F3] dark:bg-[#1F2938] p-3 text-xs space-y-1">
              <div>
                <strong>Hook Overlay:</strong> {compiledHookPreview}
              </div>
              <div className="font-mono text-[11px] text-[#8A5E10] dark:text-[#F2C36B]">
                {selectedTrend.hashtags.join(" ")}
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-400/50 bg-red-500/10 p-2.5 text-xs text-red-500">{errorMsg}</div>
            )}
            {statusMsg && (
              <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/10 p-2.5 text-xs text-emerald-600 dark:text-emerald-400">
                {statusMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${compiledHookPreview}\n\n${selectedTrend.hashtags.join(" ")}`);
                  setCopiedHook(true);
                  setTimeout(() => setCopiedHook(false), 1800);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8D2C6] dark:border-white/15 px-3 py-2 text-xs font-semibold"
              >
                {copiedHook ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy Hook
              </button>
              <button
                type="button"
                onClick={() => onNavigateStage("cinema_studio")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8D2C6] dark:border-white/15 px-3 py-2 text-xs font-semibold"
              >
                <Aperture className="h-3.5 w-3.5" /> Cinema Studio
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#C24127] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A6331C] disabled:opacity-60"
              >
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {generating ? "Rendering Trend..." : "Generate Trend Now"}
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Recent Trend Creations */}
      <div className="rounded-2xl border border-[#E4E0D6] dark:border-white/10 bg-white dark:bg-[#18202C] p-6">
        <h2 className="font-editorial text-lg font-medium mb-3">Recent Trend Renders</h2>
        {history.length === 0 ? (
          <p className="text-xs text-[#5C574F] dark:text-[#93A2BA]">
            No trend renders yet — pick any format above and click Generate Trend Now.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {history.slice(0, 9).map((h) => (
              <div key={h.id} className="rounded-xl border border-[#D8D2C6] dark:border-white/15 bg-[#F8F7F3] dark:bg-[#1F2938] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <strong>{h.trendName}</strong>
                  <span className="rounded-full bg-[#C24127]/15 px-2 py-0.5 font-mono text-[10px] text-[#C24127] dark:text-[#F2C36B]">
                    {h.outputMode} · {h.aspectRatio}
                  </span>
                </div>
                {h.outputPath && (
                  h.mediaKind === "video" ? (
                    <video controls playsInline preload="metadata" src={mediaUrl(h.outputPath)} className="w-full rounded-lg bg-black aspect-video object-cover" />
                  ) : (
                    <img src={mediaUrl(h.outputPath)} alt={h.trendName} className="w-full rounded-lg bg-black aspect-video object-cover" />
                  )
                )}
                <div className="text-[11px] text-[#5C574F] dark:text-[#93A2BA]">
                  Engine: <code>{h.modelId}</code> · {h.status}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
