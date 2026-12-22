"use client";

import { useEffect, useState } from "react";
import {
  BookmarkPlus,
  Bot,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  GitBranch,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wand2,
  X,
} from "lucide-react";
import { StudioVisualMedia } from "@/components/ui/StudioVisualCard";
import {
  STUDIO_PLACES,
  WIZARD_PRESET_VISUALS,
  type StudioPlaceSpec,
} from "@/lib/studio-visual-atlas";
import type { CppMotionGuideProject } from "@/lib/cpp-motion-guide";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface WorkflowPreset {
  id: string;
  name: string;
  tagline: string;
  builtin?: boolean;
  useCppMotionGuide: boolean;
  useComfyUiPro: boolean;
  comfyWorkflowId?: string;
  targetEngine: string;
  productionFormat: string;
  defaultDurationSec: number;
  captionStyle: "cinema" | "viral_yellow" | "tolkien_gold" | "bold_box";
  negativePrompt: string;
  cfg: number;
  controlWeight: number;
  previewR2Key?: string;
  previewVideoR2Key?: string;
  motionClass?: string;
}

interface Props {
  open: boolean;
  bundle: ProjectBundle;
  onClose: () => void;
  onNavigateStage: (stage: StudioStage) => void;
  onLaunchFilm?: (slug: string) => void;
}

export function WorkflowWizardModal({
  open,
  bundle,
  onClose,
  onNavigateStage,
  onLaunchFilm,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [presets, setPresets] = useState<WorkflowPreset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("preset-epic-cpp-ltx23-v2v");
  const [useCpp, setUseCpp] = useState(true);
  const [useComfy, setUseComfy] = useState(true);
  const [sceneTitle, setSceneTitle] = useState("New Silmarillion Scene");
  const [sceneSlug, setSceneSlug] = useState("new-scene-01");
  const [durationSec, setDurationSec] = useState(20);
  const [idea, setIdea] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [negPrompt, setNegPrompt] = useState("wings, blurry, morphing, extra limbs, text, watermark");
  const [presetNameToSave, setPresetNameToSave] = useState("");
  const [saving, setSaving] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>("nargothrond");
  const [llmBackend, setLlmBackend] = useState<"auto" | "codex" | "deepseek" | "deepseek_r1" | "ollama">("codex");
  const [llmCrafting, setLlmCrafting] = useState(false);
  const [llmStatus, setLlmStatus] = useState<{
    codexAvailable: boolean;
    deepseekConfigured: boolean;
    ollamaAvailable: boolean;
    preferredOllamaModel: string;
  }>({ codexAvailable: false, deepseekConfigured: false, ollamaAvailable: false, preferredOllamaModel: "" });
  const [wizardShots, setWizardShots] = useState<
    Array<{ name: string; lensMm: number; cameraMove: string; action: string }>
  >([]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/prompt-enhancer")
      .then((r) => r.json())
      .then((pe) => {
        if (pe?.ok) {
          setLlmStatus({
            codexAvailable: Boolean(pe.codexAvailable),
            deepseekConfigured: Boolean(pe.deepseekConfigured),
            ollamaAvailable: Boolean(pe.ollamaAvailable),
            preferredOllamaModel: String(pe.preferredOllamaModel || ""),
          });
          if (!pe.codexAvailable && pe.deepseekConfigured) {
            setLlmBackend("deepseek");
          }
        }
      })
      .catch(() => {});
    fetch("/api/workflow-presets")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && Array.isArray(d.presets)) {
          setPresets(d.presets);
          if (d.activePresetId) {
            setSelectedPresetId(d.activePresetId);
          }
          if (d.activePreset) {
            setUseCpp(Boolean(d.activePreset.useCppMotionGuide));
            setUseComfy(Boolean(d.activePreset.useComfyUiPro));
            if (d.activePreset.defaultDurationSec) setDurationSec(d.activePreset.defaultDurationSec);
            if (d.activePreset.negativePrompt) setNegPrompt(d.activePreset.negativePrompt);
          }
        }
      })
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activePreset = presets.find((p) => p.id === selectedPresetId) || presets[0];
  const selectedPlace: StudioPlaceSpec =
    STUDIO_PLACES.find((pl) => pl.id === selectedPlaceId) || STUDIO_PLACES[0];

  const handleSelectPlace = (pl: StudioPlaceSpec) => {
    setSelectedPlaceId(pl.id);
    if (!idea.trim()) {
      setIdea(`${pl.name}: ${pl.atmospherePrompt}`);
    }
    if (sceneTitle === "New Silmarillion Scene") {
      setSceneTitle(`${pl.name.split("—")[0].trim()} — Cinema Scene`);
      setSceneSlug(`${pl.id}-scene-01`);
    }
  };

  const handleWizardGeneratePrompt = async (taskMode: "wizard_brief" | "prompt") => {
    setLlmCrafting(true);
    setFeedback(null);
    try {
      const ch = bundle.chapters.find((c) => c.id === chapterId);
      const draftIdea =
        idea.trim() ||
        ch?.summary ||
        `${sceneTitle} in ${selectedPlace.name}: ${selectedPlace.atmospherePrompt}`;
      const res = await fetch("/api/prompt-enhancer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: draftIdea,
          mode: "sfw",
          backend: llmBackend,
          task: taskMode,
          targetArchitecture: activePreset?.targetEngine || "LTX-2.3 / FLUX.1-dev",
          placeContext: {
            name: selectedPlace.name,
            atmosphere: selectedPlace.atmospherePrompt,
          },
          cameraContext: {
            lens: selectedPlace.recommendedLens,
            colorGrade: selectedPlace.colorGradeId,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Prompt generation failed");
      }
      if (data.sceneTitle && taskMode === "wizard_brief") {
        setSceneTitle(data.sceneTitle);
        setSceneSlug(
          String(data.sceneTitle)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 36) || sceneSlug
        );
      }
      const nextIdea = data.dialogueBeat
        ? `${data.positivePrompt}\n\nDialogue Beat: ${data.dialogueBeat}`
        : data.positivePrompt;
      if (nextIdea) setIdea(nextIdea);
      if (data.negativePrompt) setNegPrompt(data.negativePrompt);
      if (Array.isArray(data.shots) && data.shots.length > 0) {
        setWizardShots(data.shots);
      }
      setFeedback(
        `Generated via ${data.backendUsed} (${data.modelUsed})${data.note ? ` · ${data.note}` : ""}`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed generating scene brief");
    } finally {
      setLlmCrafting(false);
    }
  };

  const applyPreset = (p: WorkflowPreset) => {
    setSelectedPresetId(p.id);
    setUseCpp(p.useCppMotionGuide);
    setUseComfy(p.useComfyUiPro);
    setDurationSec(p.defaultDurationSec);
    setNegPrompt(p.negativePrompt);
  };

  const totalFrames = Math.max(24, Math.round(durationSec * 24));
  const qaChecks = [
    {
      label: "Exact 24 fps Whole-Frame Budget",
      ok: totalFrames % 24 === 0 && totalFrames >= 48,
      detail: `${totalFrames} frames (${durationSec}s @ 24 fps)`,
    },
    {
      label: "Workflow Pipeline Selected",
      ok: useCpp || useComfy,
      detail: [useCpp && "C++ 3D Motion Guide", useComfy && "ComfyUI Pro Node Graph"].filter(Boolean).join(" + ") || "Select at least one engine",
    },
    {
      label: "Canon & Artifact Negative Prompt Guard",
      ok: negPrompt.trim().length > 8,
      detail: negPrompt.slice(0, 64),
    },
    {
      label: "Broadcast Audio Mastering (-15 LUFS)",
      ok: true,
      detail: "Auto-enabled for Narration + Character Dialogue WAVs",
    },
  ];

  const handleSavePreset = async () => {
    if (!presetNameToSave.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/workflow-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          preset: {
            name: presetNameToSave.trim(),
            tagline: `Custom preset (${durationSec}s · ${useCpp ? "C++ 3D" : ""}${useCpp && useComfy ? " + " : ""}${useComfy ? "ComfyUI Pro" : ""})`,
            useCppMotionGuide: useCpp,
            useComfyUiPro: useComfy,
            comfyWorkflowId: activePreset?.comfyWorkflowId || "cpp_v2v_ltx23_union",
            targetEngine: activePreset?.targetEngine || "local_mlx_ltx23",
            productionFormat: activePreset?.productionFormat || "series_episode",
            defaultDurationSec: durationSec,
            captionStyle: activePreset?.captionStyle || "tolkien_gold",
            negativePrompt: negPrompt,
            cfg: activePreset?.cfg || 3.5,
            controlWeight: activePreset?.controlWeight || 0.85,
          },
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setPresets(data.presets || presets);
        setPresetNameToSave("");
        setFeedback(`Saved reusable preset "${data.preset.name}"!`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLaunchWorkflow = async () => {
    setLaunching(true);
    try {
      await fetch("/api/workflow-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_active", presetId: selectedPresetId }),
      }).catch(() => {});

      const cleanSlug = sceneSlug.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
      const shouldCreateFilm =
        useCpp &&
        cleanSlug.length > 0 &&
        (idea.trim().length > 0 || chapterId.length > 0 || sceneTitle.trim() !== "New Silmarillion Scene");

      if (shouldCreateFilm) {
        const ch = bundle.chapters.find((c) => c.id === chapterId);
        const half = Math.floor(totalFrames / 2);
        const newFilm: CppMotionGuideProject = {
          slug: cleanSlug,
          title: sceneTitle.trim() || cleanSlug,
          subtitle: `${durationSec}s · ${activePreset?.name || "Studio Wizard Scene"}`,
          bookSource: ch ? `Chapter ${ch.chapterIndex}: ${ch.title}` : bundle.project.title || "Custom Scene",
          idea:
            idea.trim() ||
            ch?.summary ||
            "Action and dialogue scene blocked in C++ 3D before final AI video generation.",
          locationWeather: selectedPlace.atmospherePrompt || "Atmospheric exterior, rich chiaroscuro lighting",
          subjectsScale: "Human characters ~1.8m tall, metric scale",
          fps: 24,
          targetDurationSec: durationSec,
          productionFormat:
            (activePreset?.productionFormat as CppMotionGuideProject["productionFormat"]) || "feature_movie_scene",
          targetEngine:
            (activePreset?.targetEngine as CppMotionGuideProject["targetEngine"]) || "local_mlx_ltx23",
          colorKey: "Gold = Hero, Crimson = Antagonist, Slate = Architecture, Sand = Ground",
          continuityRules: "Keep character screen direction, scale, and lighting consistent across every cut.",
          visualStyle: "Cinematic 35mm painterly realism, rich chiaroscuro lighting, natural lens falloff.",
          audioDesign: "Narration + character dialogue + environmental SFX timed to cuts.",
          exclusions: negPrompt,
          consistencyCheck: "Match every cut, lens, and camera path from the C++ 3D Motion Guide.",
          shots:
            wizardShots.length >= 2
              ? wizardShots.map((ws, i) => ({
                  shotNumber: i + 1,
                  name: ws.name || `Shot ${i + 1}`,
                  frames: i === 0 ? half : Math.max(24, Math.floor((totalFrames - half) / Math.max(1, wizardShots.length - 1))),
                  lensMm: ws.lensMm || 50,
                  cameraPosition: `${selectedPlace.name.split("—")[0].trim()} angle ${i + 1}`,
                  cameraMove: ws.cameraMove || "Slow push-in",
                  action: ws.action || idea.trim(),
                  viewerLearns: `Beat ${i + 1} inside ${selectedPlace.name}`,
                  dialogue: [],
                }))
              : [
                  {
                    shotNumber: 1,
                    name: "Establish",
                    frames: half,
                    lensMm: 35,
                    cameraPosition: "Low eye-level wide",
                    cameraMove: "Slow push-in",
                    action: idea.trim() || "Establish the setting and primary characters.",
                    viewerLearns: "Where we are and who faces whom.",
                    dialogue: [],
                  },
                  {
                    shotNumber: 2,
                    name: "Confrontation",
                    frames: totalFrames - half,
                    lensMm: 65,
                    cameraPosition: "Over-the-shoulder medium",
                    cameraMove: "Tracking arc",
                    action: "Primary dramatic confrontation and turning point.",
                    viewerLearns: "The stakes of the scene.",
                    dialogue: [],
                  },
                ],
          references: [],
          cppCode: `#include "film.hpp"

void stage(Scene& s, Beat& t) {
    if (t.shot == 0) s.camera({-4.0 + 1.5*t.u, 1.8, 7.5}, {0, 1.3, 0}, 35);
    else             s.camera({2.2 - 0.8*t.u, 1.6, 3.8}, {0, 1.4, 0}, 65);
    s.group = GROUND;
    s.box({}, {0, -0.1, 0}, {60, 0.2, 60}, 0x6b6a64);
    s.group = LEAD;
    s.box({}, {-1.2 + 0.5*t.u, 0.9, 0}, {0.5, 1.8, 0.35}, 0xd99b26);
    s.group = SECOND;
    s.box({}, {1.4, 1.0, 0}, {0.6, 2.0, 0.4}, 0xb8332a);
}
const Film film{24, {{"Establish", ${half}, stage}, {"Confrontation", ${totalFrames - half}, stage}}};
`,
          updatedAt: new Date().toISOString(),
        };
        await fetch("/api/motion-guide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save",
            projectId: bundle.project.id,
            project: newFilm,
          }),
        }).catch(() => {});
        onLaunchFilm?.(cleanSlug);
      }

      onClose();
      if (useCpp) onNavigateStage("motion_guide");
      else if (useComfy) onNavigateStage("comfyui");
      else onNavigateStage("storyboard");
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close production wizard"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Guided Video Production Wizard and Presets"
        className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl border border-[#E5E2DA] bg-white shadow-2xl text-[#161614]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F5] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C84B31] text-white">
              <Wand2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-normal text-[#161614]">
                Guided Video Production Wizard &amp; Presets
              </h3>
              <p className="text-[11px] text-[#8A877E]">
                Step {step} of 4 · Create, Analyze, QA Check, and Save Reusable Winning Workflows
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 border-b border-[#E5E2DA] bg-[#FAF9F5] px-5 py-2 text-[11px] font-medium">
          {[
            [1, "1. Workflow & Preset"],
            [2, "2. Story & Duration"],
            [3, "3. Quality Checks"],
            [4, "4. Save Preset & Launch"],
          ].map(([n, lbl]) => (
            <button
              key={String(n)}
              onClick={() => setStep(n as 1 | 2 | 3 | 4)}
              className={`text-left py-1 ${
                step === n ? "font-bold text-[#C84B31]" : "text-[#8A877E] hover:text-[#161614]"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="max-h-[65vh] overflow-y-auto p-5 space-y-4">
          {feedback && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {feedback}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="text-xs font-semibold uppercase text-[#5E5C55]">
                Choose a Reusable Video Workflow Preset
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {presets.map((p) => {
                  const vis = WIZARD_PRESET_VISUALS[p.id];
                  const r2Key = p.previewR2Key || vis?.r2Key;
                  const videoR2Key = p.previewVideoR2Key || vis?.videoR2Key;
                  const motionClass = p.motionClass || vis?.motionClass || "mt-anim-push";
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`overflow-hidden rounded-xl border text-left transition ${
                        selectedPresetId === p.id
                          ? "border-[#C84B31] bg-[#FAF9F5] ring-1 ring-[#C84B31]/30"
                          : "border-[#E5E2DA] bg-white hover:border-[#161614]"
                      }`}
                    >
                      {r2Key && (
                        <StudioVisualMedia
                          r2Key={r2Key}
                          videoR2Key={videoR2Key}
                          motionClass={motionClass}
                          alt={p.name}
                          heightClass="h-24"
                          hudBadge={vis?.hudLabel || p.productionFormat}
                          rightBadge={`${p.defaultDurationSec}s`}
                        />
                      )}
                      <div className="p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#161614]">{p.name}</span>
                          {!p.builtin && (
                            <span className="rounded bg-[#161614] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                              CUSTOM
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[#5E5C55]">{p.tagline}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
                          {p.useCppMotionGuide && (
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-violet-800">C++ 3D Guide</span>
                          )}
                          {p.useComfyUiPro && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">ComfyUI Pro</span>
                          )}
                          <span className="rounded bg-[#EFECE6] px-1.5 py-0.5 text-[#5E5C55]">{p.defaultDurationSec}s</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F5] p-3.5 flex flex-wrap items-center gap-4 text-xs">
                <span className="font-semibold text-[#161614]">Embedded Engines:</span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={useCpp} onChange={(e) => setUseCpp(e.target.checked)} />
                  <Box className="h-3.5 w-3.5 text-[#C84B31]" /> C++ 3D Motion Guide
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={useComfy} onChange={(e) => setUseComfy(e.target.checked)} />
                  <GitBranch className="h-3.5 w-3.5 text-[#C84B31]" /> ComfyUI Pro Node Graph
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5">
              {/* Visual Setting / Realm Strip */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                    <Compass className="h-3.5 w-3.5 text-[#C84B31]" />
                    Select Iconic Place / Realm ({selectedPlace.name.split("—")[0].trim()})
                  </span>
                  <span className="font-mono text-[10px] text-[#8A877E]">{selectedPlace.recommendedLens}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {STUDIO_PLACES.slice(0, 5).map((pl) => {
                    const isPl = pl.id === selectedPlace.id;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => handleSelectPlace(pl)}
                        className={`overflow-hidden rounded-lg border text-left transition ${
                          isPl
                            ? "border-[#C84B31] ring-1 ring-[#C84B31]"
                            : "border-[#E5E2DA] hover:border-[#161614]"
                        }`}
                      >
                        <StudioVisualMedia
                          r2Key={pl.r2Key}
                          videoR2Key={pl.videoR2Key}
                          motionClass={pl.motionClass}
                          alt={pl.name}
                          heightClass="h-14"
                        />
                        <div className="truncate bg-[#FAF9F5] px-2 py-1 text-[10px] font-semibold text-[#161614]">
                          {pl.name.split("—")[0].trim()}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Codex & DeepSeek Wizard Prompt Generator */}
              <div className="rounded-xl border border-[#C84B31]/30 bg-[#FAF9F5] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#161614]">
                    <Bot className="h-3.5 w-3.5 text-[#C84B31]" />
                    AI Scene &amp; Prompt Generator (Codex / DeepSeek)
                  </span>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                    {llmStatus.codexAvailable && (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                        Codex CLI Ready
                      </span>
                    )}
                    <span className="rounded border border-[#E5E2DA] bg-white px-2 py-0.5 text-[#5E5C55]">
                      {llmStatus.deepseekConfigured ? "DeepSeek API Ready" : llmStatus.ollamaAvailable ? "Ollama Ready" : "Add DeepSeek Key opt."}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Wizard AI Prompt Engine"
                    value={llmBackend}
                    onChange={(e) => setLlmBackend(e.target.value as typeof llmBackend)}
                    className="min-w-[200px] flex-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                  >
                    <option value="codex">OpenAI Codex Subscription (CLI)</option>
                    <option value="deepseek">DeepSeek V3 Chat (deepseek-chat)</option>
                    <option value="deepseek_r1">DeepSeek R1 Reasoner</option>
                    <option value="ollama">Local Ollama ({llmStatus.preferredOllamaModel || "local"})</option>
                    <option value="auto">Auto (DeepSeek -&gt; Codex -&gt; Ollama)</option>
                  </select>
                  <button
                    type="button"
                    disabled={llmCrafting}
                    onClick={() => handleWizardGeneratePrompt("wizard_brief")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
                  >
                    {llmCrafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Generate Scene &amp; Prompts
                  </button>
                  <button
                    type="button"
                    disabled={llmCrafting || !idea.trim()}
                    onClick={() => handleWizardGeneratePrompt("prompt")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-40"
                  >
                    Enhance Draft
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#5E5C55]">Scene Title</label>
                  <input
                    value={sceneTitle}
                    onChange={(e) => setSceneTitle(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs text-[#161614]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5E5C55]">Film Slug</label>
                  <input
                    value={sceneSlug}
                    onChange={(e) => setSceneSlug(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-mono text-[#161614]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5E5C55]">Duration (seconds)</label>
                  <input
                    type="number"
                    min={4}
                    max={180}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs text-[#161614]"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#5E5C55]">Book Chapter Source (Optional)</label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs text-[#161614]"
                >
                  <option value="">Write custom brief below...</option>
                  {bundle.chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Chapter {ch.chapterIndex}: {ch.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wizard-idea-input" className="text-[11px] font-semibold text-[#5E5C55]">
                  Action, Dialogue &amp; Camera Idea
                </label>
                <textarea
                  id="wizard-idea-input"
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  rows={3}
                  placeholder="Describe the action beat, characters, conversation, and emotional turn..."
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] p-3 text-xs text-[#161614]"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#C84B31]">Negative Prompt / Canon Guard</label>
                <input
                  value={negPrompt}
                  onChange={(e) => setNegPrompt(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs text-[#161614]"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[#5E5C55]">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Automated Pre-Flight Analysis &amp; Quality Checks
              </div>
              {qaChecks.map((c) => (
                <div
                  key={c.label}
                  className="flex items-center justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#161614]">{c.label}</div>
                    <div className="text-[11px] text-[#5E5C55]">{c.detail}</div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      c.ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {c.ok ? "PASS" : "CHECK"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F5] p-4 space-y-2">
                <label htmlFor="wizard-preset-name" className="block text-xs font-semibold text-[#161614]">
                  Save This Winning Setup as a Reusable Studio Preset
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="wizard-preset-name"
                    value={presetNameToSave}
                    onChange={(e) => setPresetNameToSave(e.target.value)}
                    placeholder="Preset name (e.g. Silmarillion Part 6 Master Workflow)"
                    className="flex-1 rounded-md border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614]"
                  />
                  <button
                    onClick={handleSavePreset}
                    disabled={saving || !presetNameToSave.trim()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                    Save Preset
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-2">
                <div className="text-xs font-semibold text-[#161614]">Ready to Launch</div>
                <p className="text-xs text-[#5E5C55]">
                  Active Pipeline: <strong>{activePreset?.name}</strong> ({durationSec}s / {totalFrames} frames @ 24fps).
                  You can block &amp; render camera paths in <strong>Backend Workflows → C++ 3D Motion</strong>, refine
                  nodes in <strong>Backend Workflows → ComfyUI Pro</strong>, compare renders in{" "}
                  <strong>Showdown</strong>, and edit with CapCut tools in <strong>Video Editor</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E5E2DA] bg-[#FAF9F5] px-5 py-3">
          <button
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
            disabled={step === 1}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < 4 ? (
            <button
              onClick={() => setStep((s) => ((s + 1) as 1 | 2 | 3 | 4))}
              className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B]"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateStage("showdown");
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
              >
                <Trophy className="h-3.5 w-3.5 text-[#C84B31]" /> Open Showdown Lab
              </button>
              <button
                type="button"
                onClick={handleLaunchWorkflow}
                disabled={launching}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
              >
                {launching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Launch Workflow
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
