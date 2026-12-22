"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Film,
  Flame,
  Globe,
  Loader2,
  Maximize2,
  Music,
  Play,
  RefreshCw,
  Scissors,
  Sparkles,
  Subtitles,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { ExplainerBlueprintSegment } from "@/lib/explainer-blueprints";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface ExplainerLanguage {
  code: string;
  label: string;
  voice: string;
  engine: string;
}

interface ExplainerRecipe {
  id: string;
  mode: "book_summary" | "character" | "location" | "prop" | "blueprint";
  category?: "documentary" | "lotr_bridge" | "global_short";
  title: string;
  subtitle: string;
  targetId?: string;
  matchedShotCount: number;
  estimatedSourceMin: number;
  suggestedDurationMin: number;
  format?: "16x9" | "9x16";
  debateQuestion?: string;
  tags?: string[];
  segments?: ExplainerBlueprintSegment[];
}

interface BuiltExplainer {
  slug: string;
  title: string;
  lang?: string;
  format?: string;
  durationSec?: number;
  mp4Path: string;
  srtPath?: string;
  metadataPath?: string;
  description?: string;
  pinnedComment?: string;
  sizeMb: number;
  createdAt: string;
}

interface ExplainerPayload {
  brollLibrary: { readyShotCount: number; totalReadyMin: number };
  languages: ExplainerLanguage[];
  recipes: ExplainerRecipe[];
  explainers: BuiltExplainer[];
}

export function ExplainerStudioStage({
  bundle,
  selectedEpisodeId,
  onBundleUpdate,
  onNavigateStage,
}: {
  bundle: ProjectBundle;
  selectedEpisodeId?: string;
  onBundleUpdate?: (b: ProjectBundle) => void;
  onNavigateStage?: (stage: StudioStage) => void;
}) {
  const [data, setData] = useState<ExplainerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "blueprint" | "cast_world">("all");
  const [selectedRecipe, setSelectedRecipe] = useState<ExplainerRecipe | null>(null);
  const [lightboxPreview, setLightboxPreview] = useState<{ src: string; title: string } | null>(null);
  const [sendingToEditor, setSendingToEditor] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [lang, setLang] = useState("en-gb");
  const [voiceProvider, setVoiceProvider] = useState<"auto" | "elevenlabs">("auto");
  const [elevenlabsVoiceId, setElevenlabsVoiceId] = useState("JBFqnCBsd6RMkjVDRZzb");
  const [elevenlabsApiKey, setElevenlabsApiKey] = useState("");
  const [avatarProvider, setAvatarProvider] = useState<"none" | "heygen" | "local_portrait">("none");
  const [heygenAvatarId, setHeygenAvatarId] = useState("josh_lite3_20230714");
  const [avatarLayout, setAvatarLayout] = useState<"pip_circle" | "split_host">("pip_circle");
  const [heygenApiKey, setHeygenApiKey] = useState("");
  const [format, setFormat] = useState<"16x9" | "9x16">("16x9");
  const [enableMusic, setEnableMusic] = useState(true);
  const [foleyPreset, setFoleyPreset] = useState<"valinor_harp" | "rain_hearth" | "battle_wind" | "none">("valinor_harp");
  const [debateQuestion, setDebateQuestion] = useState("");
  const [scriptText, setScriptText] = useState("");
  const [useStructuredSegments, setUseStructuredSegments] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<BuiltExplainer | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/explainers`);
      if (!res.ok) throw new Error("Could not load Explainer Studio data");
      const json = (await res.json()) as ExplainerPayload;
      setData(json);
      if (!selectedRecipe && json.recipes[0]) {
        const first = json.recipes[0];
        setSelectedRecipe(first);
        setTitle(first.title);
        setFormat(first.format || "16x9");
        setDebateQuestion(first.debateQuestion || "");
        if (first.segments && first.segments.length > 0) {
          setUseStructuredSegments(true);
          setScriptText(
            first.segments
              .map((s) => `[${s.chapterLabel}] ${s.headline}\n${s.narration}`)
              .join("\n\n")
          );
        }
      }
      if (!previewItem && json.explainers[0]) {
        setPreviewItem(json.explainers[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [bundle.project.id, previewItem, selectedRecipe]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle.project.id]);

  const handleSelectRecipe = (r: ExplainerRecipe) => {
    setSelectedRecipe(r);
    setTitle(r.title);
    setFormat(r.format || "16x9");
    setDebateQuestion(
      r.debateQuestion ||
        `What moment in ${r.title} shocked you most? Share your take in the comments!`
    );
    setStatusMsg(null);
    setErrorMsg(null);
    if (r.segments && r.segments.length > 0) {
      setUseStructuredSegments(true);
      setScriptText(
        r.segments
          .map((s) => `[${s.chapterLabel}] ${s.headline}\n${s.narration}`)
          .join("\n\n")
      );
    } else {
      setUseStructuredSegments(false);
      setScriptText(
        `Most Lord of the Rings fans only know the surface of ${r.title}. Yet hidden inside J.R.R. Tolkien's First Age chronicles and private letters is a story far older and darker than the War of the Ring.\n\nIn this Chronicles of Arda documentary, we trace every pivotal turn of ${r.title} — reusing our original illustrated cinema library and archival maps so you see the Legendarium come alive.\n\nBe honest in the comments: which era of Tolkien's world deserves its own feature film next? Subscribe for Part IV of The Silmarillion Illustrated and claim our free 17-page Art Book at chroniclesofarda.com.`
      );
    }
  };

  const handleRender = async () => {
    if (!title.trim() || (!scriptText.trim() && !selectedRecipe?.segments)) return;
    setRendering(true);
    setErrorMsg(null);
    setStatusMsg(
      "Assembling 1080p24 documentary on CPU (zero GPU impact on Part IV): synthesizing neural voice, ducking Valinor orchestral score, splicing B-roll & oil plates, generating 2-line .srt..."
    );
    try {
      const langMeta = data?.languages.find((l) => l.code === lang);
      const payload: Record<string, unknown> = {
        title: title.trim(),
        mode: selectedRecipe?.mode || "custom",
        targetId: selectedRecipe?.targetId,
        lang,
        voiceId: voiceProvider === "elevenlabs" ? elevenlabsVoiceId.trim() : langMeta?.voice,
        voiceProvider,
        elevenlabsApiKey: elevenlabsApiKey.trim() || undefined,
        avatarProvider,
        avatarId: heygenAvatarId.trim() || undefined,
        avatarLayout,
        heygenApiKey: heygenApiKey.trim() || undefined,
        format,
        enableMusic,
        foleyPreset,
        debateQuestion: debateQuestion.trim(),
        tags: selectedRecipe?.tags,
      };
      if (useStructuredSegments && selectedRecipe?.segments && lang === "en-gb") {
        payload.segments = selectedRecipe.segments;
      } else {
        payload.script = scriptText.trim();
      }

      const res = await fetch(`/api/projects/${bundle.project.id}/explainers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Assembly failed");
      setStatusMsg(
        `Done! Rendered ${json.slug}.mp4 (${json.durationSec}s) + crisp .srt + chroniclesofarda.com YouTube metadata.`
      );
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Assembly failed");
      setStatusMsg(null);
    } finally {
      setRendering(false);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const visibleRecipes = (data?.recipes || []).filter((r) => {
    if (filter === "blueprint") return r.mode === "blueprint";
    if (filter === "cast_world") return r.mode !== "blueprint";
    return true;
  });

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-[#5E5C55]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#C84B31]" />
        Loading Explainer &amp; Viral Growth Studio...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Studio Header Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5E2DA] bg-white px-5 py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#C84B31]" />
            <h2 className="font-editorial text-lg text-[#161614]">
              Explainer &amp; Viral Documentary Studio
            </h2>
            <span className="rounded-full bg-[#FDF3F0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#C84B31]">
              ZERO GPU · CPU ENGINE
            </span>
          </div>
          <p className="text-xs text-[#5E5C55]">
            Turn your{" "}
            <strong className="text-[#161614]">
              {data?.brollLibrary.readyShotCount || 0} rendered cinema shots (
              {data?.brollLibrary.totalReadyMin || 0} min)
            </strong>{" "}
            + 13 pure oil plates into high-RPM 20–30 min documentaries, mainstream LOTR bridges, and
            6-language Shorts with 3-layer orchestral audio &amp; crisp 2-line{" "}
            <code className="font-mono text-[11px]">.srt</code> captions.
          </p>
        </div>

        <button
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Library
        </button>
      </section>

      {/* Main 2-Column Studio Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Blueprints & Auto-Matched B-Roll Recipes */}
        <section className="space-y-3 rounded-xl border border-[#E5E2DA] bg-white p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
              Blueprints &amp; Series Recipes
            </p>
            <div className="flex rounded-md border border-[#E5E2DA] bg-[#F6F5F1] p-0.5 text-[10px]">
              {(
                [
                  ["all", "All"],
                  ["blueprint", "Viral Bridges"],
                  ["cast_world", "Cast & Realms"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    filter === key
                      ? "bg-white text-[#161614] shadow-xs"
                      : "text-[#5E5C55] hover:text-[#161614]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {visibleRecipes.map((r) => {
              const active = selectedRecipe?.id === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => handleSelectRecipe(r)}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    active
                      ? "border-[#161614] bg-[#161614] text-white"
                      : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#161614]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold leading-snug">{r.title}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                        active
                          ? "bg-[#C84B31] text-white"
                          : r.mode === "blueprint"
                            ? "bg-[#FDF3F0] text-[#C84B31]"
                            : "bg-[#EAE6DC] text-[#5E5C55]"
                      }`}
                    >
                      {r.category === "documentary"
                        ? "DOC"
                        : r.category === "lotr_bridge"
                          ? "BRIDGE"
                          : `${r.matchedShotCount} clips`}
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
        </section>

        {/* Right: Multi-Language Producer Desk */}
        <section className="space-y-4 rounded-xl border border-[#E5E2DA] bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C84B31]" />
              <h3 className="text-sm font-semibold text-[#161614]">
                Documentary &amp; Multi-Language Assembly Desk
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setFormat("16x9")}
                className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-semibold ${
                  format === "16x9"
                    ? "border-[#161614] bg-[#161614] text-white"
                    : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
                }`}
              >
                16:9 Cinema (1080p)
              </button>
              <button
                onClick={() => setFormat("9x16")}
                className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-semibold ${
                  format === "9x16"
                    ? "border-[#161614] bg-[#161614] text-white"
                    : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
                }`}
              >
                9:16 Short / Reels
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                Video Title (High-CTR Packaging)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#161614] focus:border-[#161614] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                <Globe className="h-3 w-3 text-[#C84B31]" />
                Audio Language &amp; Neural Voice
              </label>
              <select
                value={lang}
                onChange={(e) => {
                  setLang(e.target.value);
                  if (e.target.value !== "en-gb") setUseStructuredSegments(false);
                }}
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
              >
                {(data?.languages || []).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ElevenLabs Pro Voice & HeyGen / AI Avatar Presenter Controls */}
          <div className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                Voice Engine
              </label>
              <select
                value={voiceProvider}
                onChange={(e) => setVoiceProvider(e.target.value as "auto" | "elevenlabs")}
                className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
              >
                <option value="auto">Local Kokoro / Edge Neural ($0)</option>
                <option value="elevenlabs">ElevenLabs Multilingual v2 (Pro)</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                AI Avatar Presenter Host
              </label>
              <select
                value={avatarProvider}
                onChange={(e) =>
                  setAvatarProvider(e.target.value as "none" | "heygen" | "local_portrait")
                }
                className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
              >
                <option value="none">None (Pure Illustrated Cinema)</option>
                <option value="local_portrait">Local Chronicler PiP Medallion ($0)</option>
                <option value="heygen">HeyGen Talking Avatar (API v2)</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                Presenter Layout
              </label>
              <select
                value={avatarLayout}
                onChange={(e) => setAvatarLayout(e.target.value as "pip_circle" | "split_host")}
                disabled={avatarProvider === "none"}
                className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614] disabled:opacity-45"
              >
                <option value="pip_circle">Corner Circle PiP Over B-Roll</option>
                <option value="split_host">50/50 Split Host + B-Roll</option>
              </select>
            </div>

            {voiceProvider === "elevenlabs" && (
              <>
                <div className="sm:col-span-6">
                  <input
                    type="text"
                    value={elevenlabsVoiceId}
                    onChange={(e) => setElevenlabsVoiceId(e.target.value)}
                    placeholder="ElevenLabs Voice ID (default: George British)"
                    className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
                <div className="sm:col-span-6">
                  <input
                    type="password"
                    value={elevenlabsApiKey}
                    onChange={(e) => setElevenlabsApiKey(e.target.value)}
                    placeholder="ElevenLabs API Key (or set ELEVENLABS_API_KEY env)"
                    className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
              </>
            )}

            {avatarProvider === "heygen" && (
              <>
                <div className="sm:col-span-6">
                  <input
                    type="text"
                    value={heygenAvatarId}
                    onChange={(e) => setHeygenAvatarId(e.target.value)}
                    placeholder="HeyGen Avatar ID (e.g. josh_lite3_20230714)"
                    className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
                <div className="sm:col-span-6">
                  <input
                    type="password"
                    value={heygenApiKey}
                    onChange={(e) => setHeygenApiKey(e.target.value)}
                    placeholder="HeyGen API Key (or set HEYGEN_API_KEY env)"
                    className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
              </>
            )}
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                  Narration Script (Blank lines create Documentary Chapters &amp; B-Roll Cuts)
                </label>
                {(() => {
                  const wc = scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0;
                  const estSec = Math.round((wc / 145) * 60);
                  const mm = Math.floor(estSec / 60);
                  const ss = estSec % 60;
                  return (
                    <span className="rounded bg-[#EFECE6] px-2 py-0.5 font-mono text-[10px] text-[#5E5C55]">
                      {wc} words · ~{mm}m {ss}s
                    </span>
                  );
                })()}
              </div>
              {selectedRecipe?.segments && lang === "en-gb" && (
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#5E5C55]">
                  <input
                    type="checkbox"
                    checked={useStructuredSegments}
                    onChange={(e) => setUseStructuredSegments(e.target.checked)}
                    className="accent-[#C84B31]"
                  />
                  Use Blueprint Letter Quotes &amp; Plates
                </label>
              )}
            </div>
            <textarea
              rows={9}
              value={scriptText}
              onChange={(e) => {
                setScriptText(e.target.value);
                setUseStructuredSegments(false);
              }}
              className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#161614] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                Tribal Debate Pinned Comment Prompt
              </label>
              <input
                type="text"
                value={debateQuestion}
                onChange={(e) => setDebateQuestion(e.target.value)}
                placeholder="e.g. Team Fëanor or Team Fingolfin? Vote below!"
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                Cinema Foley &amp; Sidechain
              </label>
              <select
                value={foleyPreset}
                onChange={(e) =>
                  setFoleyPreset(
                    e.target.value as "valinor_harp" | "rain_hearth" | "battle_wind" | "none"
                  )
                }
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
              >
                <option value="valinor_harp">Valinor Harp + Sidechain (-14 LUFS)</option>
                <option value="rain_hearth">Cozy Rain &amp; Hearth (Sleep/Lore)</option>
                <option value="battle_wind">Highland Battle Wind &amp; Sub-Drone</option>
                <option value="none">No Procedural Foley</option>
              </select>
            </div>

            <div className="flex items-end sm:col-span-3">
              <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]">
                <span className="flex items-center gap-1.5 font-medium">
                  <Music className="h-3.5 w-3.5 text-[#C84B31]" />
                  Valinor Score
                </span>
                <input
                  type="checkbox"
                  checked={enableMusic}
                  onChange={(e) => setEnableMusic(e.target.checked)}
                  className="accent-[#C84B31]"
                />
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-3 py-2 text-xs text-[#9E2A1C]">
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div className="rounded-lg border border-[#D4E4D8] bg-[#F2F8F4] px-3 py-2 text-xs text-[#215933]">
              {statusMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#5E5C55]">
              Auto-outputs <code className="font-mono">.mp4</code> + crisp 2-line{" "}
              <code className="font-mono">.srt</code> +{" "}
              <code className="font-mono">chroniclesofarda.com</code> SEO description.
            </span>
            <button
              onClick={handleRender}
              disabled={rendering || !title.trim() || !scriptText.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C84B31] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#A93B24] disabled:opacity-40"
            >
              {rendering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Film className="h-3.5 w-3.5" />
              )}
              {rendering ? "Rendering 1080p Documentary..." : "Render 1080p Documentary (Zero GPU)"}
            </button>
          </div>
        </section>
      </div>

      {/* Rendered Explainers Vault & Inline Screening Room */}
      <section className="rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#161614]">
              Rendered Explainers &amp; Bridges Vault ({data?.explainers.length || 0})
            </h3>
            <p className="text-[11px] text-[#5E5C55]">
              Preview rendered MP4s, download 2-line .srt subtitle files, or copy YouTube SEO
              descriptions &amp; giveaway pinned comments in one click.
            </p>
          </div>
        </div>

        {!data?.explainers.length ? (
          <div className="rounded-lg border border-dashed border-[#DDD8CC] bg-[#FAF9F6] py-10 text-center text-xs text-[#8A877E]">
            No explainer documentaries rendered yet — select any blueprint above and click{" "}
            <strong className="text-[#161614]">Render 1080p Documentary</strong>.
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-5">
              {data.explainers.map((ex) => {
                const isSelected = previewItem?.slug === ex.slug;
                return (
                  <div
                    key={ex.slug}
                    className={`rounded-lg border p-3 transition ${
                      isSelected
                        ? "border-[#161614] bg-[#FAF9F6]"
                        : "border-[#E5E2DA] bg-white hover:border-[#BDB8AC]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => setPreviewItem(ex)}
                        className="text-left text-xs font-semibold text-[#161614] hover:text-[#C84B31]"
                      >
                        {ex.title}
                      </button>
                      <span className="shrink-0 rounded bg-[#EFECE6] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#5E5C55]">
                        {ex.lang || "en-gb"} · {ex.sizeMb}MB
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => setPreviewItem(ex)}
                        className="inline-flex items-center gap-1 rounded bg-[#161614] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
                      >
                        <Play className="h-2.5 w-2.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPreview({
                            src: mediaUrl(ex.mp4Path) || "",
                            title: ex.title,
                          })
                        }
                        aria-label={`Fullscreen ${ex.title}`}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                      >
                        <Maximize2 className="h-2.5 w-2.5" />
                      </button>
                      {onNavigateStage && (
                        <button
                          type="button"
                          disabled={sendingToEditor === ex.slug}
                          onClick={async () => {
                            const epId = selectedEpisodeId || bundle.episodes[0]?.id;
                            if (!epId) return onNavigateStage("timeline");
                            setSendingToEditor(ex.slug);
                            try {
                              const res = await fetch(`/api/projects/${bundle.project.id}/timeline`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "import_video",
                                  episodeId: epId,
                                  videoPath: ex.mp4Path,
                                  clipName: ex.title,
                                }),
                              });
                              const updated = await res.json();
                              if (res.ok && updated.project && onBundleUpdate) onBundleUpdate(updated);
                              onNavigateStage("timeline");
                            } finally {
                              setSendingToEditor(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#C84B31]"
                        >
                          <Scissors className="h-2.5 w-2.5 text-[#C84B31]" />
                          {sendingToEditor === ex.slug ? "Sending..." : "To Editor"}
                        </button>
                      )}
                      <a
                        href={mediaUrl(ex.mp4Path) || "#"}
                        download={`${ex.slug}.mp4`}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                      >
                        <Download className="h-2.5 w-2.5" />
                        MP4
                      </a>
                      {ex.srtPath && (
                        <a
                          href={mediaUrl(ex.srtPath) || "#"}
                          download={`${ex.slug}.srt`}
                          className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                        >
                          <Subtitles className="h-2.5 w-2.5" />
                          .srt
                        </a>
                      )}
                      {ex.description && (
                        <button
                          onClick={() => copyText(`desc_${ex.slug}`, ex.description!)}
                          className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                        >
                          {copiedId === `desc_${ex.slug}` ? (
                            <Check className="h-2.5 w-2.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" />
                          )}
                          YT Desc
                        </button>
                      )}
                      {ex.pinnedComment && (
                        <button
                          onClick={() => copyText(`pin_${ex.slug}`, ex.pinnedComment!)}
                          className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#161614]"
                        >
                          {copiedId === `pin_${ex.slug}` ? (
                            <Check className="h-2.5 w-2.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" />
                          )}
                          Pinned Comment
                        </button>
                      )}
                      {(ex.description || ex.pinnedComment) && (
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `pack_${ex.slug}`,
                              `TITLE:\n${ex.title}\n\nDESCRIPTION:\n${ex.description || ""}\n\nPINNED COMMENT:\n${ex.pinnedComment || ""}`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-medium text-[#161614] hover:border-[#C84B31]"
                        >
                          {copiedId === `pack_${ex.slug}` ? (
                            <Check className="h-2.5 w-2.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" />
                          )}
                          YT Pack
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-7">
              {previewItem && (
                <div className="space-y-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#161614]">{previewItem.title}</span>
                    {previewItem.durationSec ? (
                      <span className="font-mono text-[10px] text-[#5E5C55]">
                        {Math.floor(previewItem.durationSec / 60)}m{" "}
                        {Math.round(previewItem.durationSec % 60)}s
                      </span>
                    ) : null}
                  </div>
                  <video
                    key={previewItem.mp4Path}
                    src={mediaUrl(previewItem.mp4Path) || undefined}
                    controls
                    className="max-h-[380px] w-full rounded-md bg-black"
                  />
                  {previewItem.pinnedComment && (
                    <div className="rounded-md border border-[#E5E2DA] bg-white p-2.5 text-[11px] text-[#5E5C55]">
                      <span className="font-mono text-[9px] font-semibold uppercase tracking-wider text-[#C84B31]">
                        Auto-Generated Pinned Debate Comment
                      </span>
                      <p className="mt-1 whitespace-pre-line text-[#161614]">
                        {previewItem.pinnedComment}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
      <MediaPreviewModal
        open={Boolean(lightboxPreview)}
        src={lightboxPreview?.src}
        title={lightboxPreview?.title}
        kind="video"
        onClose={() => setLightboxPreview(null)}
      />
    </div>
  );
}
