"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Aperture,
  Bot,
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  Film,
  FlaskConical,
  GitBranch,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mic,
  Music,
  Play,
  Plus,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  Upload,
  Video,
  Wand2,
  X,
} from "lucide-react";
import type {
  ExternalModelSpec,
  ModelModality,
  ModelParamSpec,
  WorkflowRecipe,
  CameraBodySpec,
  LensFamilySpec,
  ColorGradeSpec,
  CameraMovePreset,
} from "@/lib/external-models";
import { compileCinemaPayload } from "@/lib/external-models";
import type {
  ChannelArchetype,
  MusicVideoStylePreset,
  VideoFormatSpec,
} from "@/lib/channel-blueprints";
import { StudioVisualMedia } from "@/components/ui/StudioVisualCard";
import {
  CAMERA_MOVE_ANIM_MAP,
  STUDIO_PLACES,
  type StudioPlaceSpec,
} from "@/lib/studio-visual-atlas";
import type { ProjectBundle, StudioStage } from "@/lib/types";
import type { ActiveLoraEntry } from "@/lib/lora-registry";
import type { ReverseEngineeredBlueprint } from "@/app/api/reverse-engineer-video/route";
import type { MusicVideoPlan, MusicVideoShot } from "@/app/api/music-video/route";
import type { RunCinemaGenerationResult } from "@/lib/external-api-runner";

interface ElementItem {
  id: string;
  kind: "character" | "location" | "prop";
  name: string;
  imagePath: string;
  promptCue: string;
}

interface Props {
  bundle: ProjectBundle;
  onOpenSettings: () => void;
  onNavigateStage: (stage: StudioStage) => void;
  onLaunchFilm?: (slug: string) => void;
}

type StudioSubTab = "director" | "music_video" | "reverse" | "recipes" | "channel_types";

export function CinemaStudioStage({
  bundle,
  onOpenSettings,
  onNavigateStage,
  onLaunchFilm,
}: Props) {
  const router = useRouter();
  const projectId = bundle.project.id;

  const [subTab, setSubTab] = useState<StudioSubTab>("director");
  const [loading, setLoading] = useState(true);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Catalog state loaded from /api/cinema-studio
  const [models, setModels] = useState<ExternalModelSpec[]>([]);
  const [cameraBodies, setCameraBodies] = useState<CameraBodySpec[]>([]);
  const [lensFamilies, setLensFamilies] = useState<LensFamilySpec[]>([]);
  const [focalLengths, setFocalLengths] = useState<Array<{ id: string; label: string; promptSnippet: string }>>([]);
  const [apertures, setApertures] = useState<Array<{ id: string; label: string; promptSnippet: string }>>([]);
  const [colorGrades, setColorGrades] = useState<ColorGradeSpec[]>([]);
  const [cameraMoves, setCameraMoves] = useState<CameraMovePreset[]>([]);
  const [recipes, setRecipes] = useState<WorkflowRecipe[]>([]);
  const [readiness, setReadiness] = useState<Record<string, { configured: boolean; source: string }>>({});
  const [elements, setElements] = useState<{
    characters: ElementItem[];
    locations: ElementItem[];
    props: ElementItem[];
    diskImages: Array<{ label: string; relPath: string }>;
  }>({ characters: [], locations: [], props: [], diskImages: [] });
  const [history, setHistory] = useState<RunCinemaGenerationResult[]>([]);

  // Director configuration state
  const [modality, setModality] = useState<ModelModality>("video");
  const [selectedModelId, setSelectedModelId] = useState<string>("higgsfield-cinema-4");
  const [basePrompt, setBasePrompt] = useState<string>(
    "Warrior Túrin Turambar wearing the gilded winged Dragon-helm strides forward across the shattered granite bridge of Nargothrond raising cold black sword Gurthang as dragon fire illuminates drifting ash."
  );
  const [cameraBodyId, setCameraBodyId] = useState("arri_alexa_65");
  const [lensId, setLensId] = useState("anamorphic");
  const [focalMm, setFocalMm] = useState("35mm");
  const [apertureId, setApertureId] = useState("f2_0");
  const [colorGradeId, setColorGradeId] = useState("chiaroscuro_amber");
  const [cameraMoveId, setCameraMoveId] = useState("dolly_push");
  const [moveCategoryFilter, setMoveCategoryFilter] = useState<"All" | CameraMovePreset["category"]>("All");
  const [paramValues, setParamValues] = useState<Record<string, unknown>>({});
  const [showPayloadJson, setShowPayloadJson] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);

  // Reverse Engineer Video state
  const [blueprints, setBlueprints] = useState<ReverseEngineeredBlueprint[]>([]);
  const [activeBlueprintId, setActiveBlueprintId] = useState<string>("");
  const [projectVideos, setProjectVideos] = useState<Array<{ label: string; relPath: string; sizeMb: number }>>([]);
  const [revSourceKind, setRevSourceKind] = useState<"project" | "url" | "upload">("project");
  const [revProjectPath, setRevProjectPath] = useState("");
  const [revVideoUrl, setRevVideoUrl] = useState("");
  const [revFile, setRevFile] = useState<File | null>(null);
  const [revTitle, setRevTitle] = useState("");
  const [revNotes, setRevNotes] = useState("");

  // Music Video Studio (RAVNIR Beat-Sync) & Channel Types state
  const [channelArchetypes, setChannelArchetypes] = useState<ChannelArchetype[]>([]);
  const [videoFormats, setVideoFormats] = useState<VideoFormatSpec[]>([]);
  const [musicStyles, setMusicStyles] = useState<MusicVideoStylePreset[]>([]);
  const [mvPlans, setMvPlans] = useState<MusicVideoPlan[]>([]);
  const [activeMvPlanId, setActiveMvPlanId] = useState("");
  const [projectAudioFiles, setProjectAudioFiles] = useState<Array<{ label: string; relPath: string; sizeKb: number }>>([]);
  const [mvStyleId, setMvStyleId] = useState("ravnir_viking");
  const [mvSourceKind, setMvSourceKind] = useState<"project" | "upload" | "bpm">("project");
  const [mvAudioPath, setMvAudioPath] = useState("");
  const [mvFile, setMvFile] = useState<File | null>(null);
  const [mvTitle, setMvTitle] = useState("Where Wolves Become King");
  const [mvBpm, setMvBpm] = useState<number>(0);
  const [mvDuration, setMvDuration] = useState<number>(60);
  const [mvLyrics, setMvLyrics] = useState("");
  const [launchingArchId, setLaunchingArchId] = useState<string | null>(null);
  const [activeLoras, setActiveLoras] = useState<ActiveLoraEntry[]>([]);

  // Codex & DeepSeek AI Prompt Crafter state
  const [dsBackend, setDsBackend] = useState<"auto" | "codex" | "deepseek" | "deepseek_r1" | "ollama">("auto");
  const [dsForceNsfw, setDsForceNsfw] = useState(false);
  const [dsCrafting, setDsCrafting] = useState(false);
  const [ageVerified18Plus, setAgeVerified18Plus] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>("nargothrond");
  const [promptEngineStatus, setPromptEngineStatus] = useState<{
    codexAvailable: boolean;
    deepseekConfigured: boolean;
    ollamaAvailable: boolean;
    preferredOllamaModel: string;
  }>({ codexAvailable: false, deepseekConfigured: false, ollamaAvailable: false, preferredOllamaModel: "" });

  // Modal Lightbox for Contact Sheets / Renders
  const [lightboxMedia, setLightboxMedia] = useState<{ src: string; title: string; kind: "image" | "video" | "audio" } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [csRes, revRes, mvRes, loraRes, peRes] = await Promise.all([
        fetch(`/api/cinema-studio?projectId=${encodeURIComponent(projectId)}`),
        fetch(`/api/reverse-engineer-video?projectId=${encodeURIComponent(projectId)}`),
        fetch(`/api/music-video?projectId=${encodeURIComponent(projectId)}`),
        fetch(`/api/lora-manager?projectId=${encodeURIComponent(projectId)}`),
        fetch("/api/prompt-enhancer"),
      ]);
      const cs = await csRes.json();
      const rv = await revRes.json();
      const mv = await mvRes.json();
      const lr = await loraRes.json().catch(() => null);
      const pe = await peRes.json().catch(() => null);
      if (lr?.ok && Array.isArray(lr.activeStack)) {
        setActiveLoras(lr.activeStack);
      }
      if (pe?.ok) {
        setPromptEngineStatus({
          codexAvailable: Boolean(pe.codexAvailable),
          deepseekConfigured: Boolean(pe.deepseekConfigured),
          ollamaAvailable: Boolean(pe.ollamaAvailable),
          preferredOllamaModel: String(pe.preferredOllamaModel || ""),
        });
      }
      if (cs.ok) {
        setModels(cs.models || []);
        setCameraBodies(cs.cameraBodies || []);
        setLensFamilies(cs.lensFamilies || []);
        setFocalLengths(cs.focalLengths || []);
        setApertures(cs.apertures || []);
        setColorGrades(cs.colorGrades || []);
        setCameraMoves(cs.cameraMoves || []);
        setRecipes(cs.recipes || []);
        setReadiness(cs.providerReadiness || {});
        setElements(cs.elements || { characters: [], locations: [], props: [], diskImages: [] });
        setHistory(cs.history || []);
      }
      if (rv.ok) {
        setBlueprints(rv.blueprints || []);
        if (rv.blueprints?.[0]?.id) {
          setActiveBlueprintId((prev) => prev || rv.blueprints[0].id);
        }
        setProjectVideos(rv.projectVideos || []);
        if (rv.projectVideos?.[0]?.relPath) {
          setRevProjectPath((prev) => prev || rv.projectVideos[0].relPath);
        }
      }
      if (mv.ok) {
        setChannelArchetypes(mv.channelArchetypes || []);
        setVideoFormats(mv.videoTypes || []);
        setMusicStyles(mv.musicStyles || []);
        setMvPlans(mv.plans || []);
        if (mv.plans?.[0]?.id) {
          setActiveMvPlanId((prev) => prev || mv.plans[0].id);
        }
        setProjectAudioFiles(mv.projectAudioFiles || []);
        if (mv.projectAudioFiles?.[0]?.relPath) {
          setMvAudioPath((prev) => prev || mv.projectAudioFiles[0].relPath);
        }
      }
    } catch {
      setErrorMsg("Failed to load Cinema Studio configuration.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    try {
      setAgeVerified18Plus(localStorage.getItem("movietime_age_verified_18") === "1");
      const raw = localStorage.getItem("movietime_pending_director_prompt");
      if (raw) {
        localStorage.removeItem("movietime_pending_director_prompt");
        const parsed = JSON.parse(raw) as { positivePrompt?: string; negativePrompt?: string };
        if (parsed.positivePrompt) setBasePrompt(parsed.positivePrompt);
        if (parsed.negativePrompt) {
          setParamValues((prev) => ({ ...prev, negative_prompt: parsed.negativePrompt }));
        }
        setStatusMsg("Imported DeepSeek AI crafted prompt from Models & LoRAs.");
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!lightboxMedia) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxMedia(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxMedia]);

  const modalityModels = useMemo(
    () => models.filter((m) => m.modality === modality),
    [models, modality]
  );

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) || modalityModels[0] || models[0],
    [models, selectedModelId, modalityModels]
  );

  const selectModality = (nextMod: ModelModality) => {
    setModality(nextMod);
    const first = models.find((m) => m.modality === nextMod);
    if (first) {
      setSelectedModelId(first.id);
      const nextParams: Record<string, unknown> = {};
      for (const p of first.params) nextParams[p.key] = p.default;
      setParamValues(nextParams);
    }
  };

  const selectModel = (modelId: string) => {
    setSelectedModelId(modelId);
    const m = models.find((x) => x.id === modelId);
    if (m) {
      setModality(m.modality);
      const defaults: Record<string, unknown> = {};
      for (const p of m.params) defaults[p.key] = paramValues[p.key] ?? p.default;
      setParamValues(defaults);
    }
  };

  const isModelReady = (m?: ExternalModelSpec): boolean => {
    if (!m) return false;
    const primary = readiness[m.provider]?.configured;
    const fb = m.fallbackProvider ? readiness[m.fallbackProvider]?.configured : false;
    return Boolean(primary || fb);
  };

  const enabledLorasPayload = useMemo(
    () =>
      activeLoras
        .filter((l) => l.enabled)
        .map((l) => ({
          name: l.name,
          filename: l.filename,
          weight: l.weight,
          clipWeight: l.clipWeight,
          triggerWords: l.triggerWords,
          injectTriggers: l.injectTriggers,
          localPath: l.localPath,
          remoteUrl: l.remoteUrl,
          baseModel: l.baseModel,
        })),
    [activeLoras]
  );

  const toggleActiveLora = async (id: string) => {
    const next = activeLoras.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l));
    setActiveLoras(next);
    await fetch("/api/lora-manager", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_stack", projectId, stack: next }),
    }).catch(() => null);
  };

  const hasActiveNsfwLora = useMemo(
    () => activeLoras.some((l) => l.enabled && l.nsfw),
    [activeLoras]
  );

  const effectiveDeepseekNsfwMode = ageVerified18Plus && (hasActiveNsfwLora || dsForceNsfw);

  const handleCraftWithDeepSeek = async () => {
    if (!basePrompt.trim() || dsCrafting) return;
    setDsCrafting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const mode: "sfw" | "nsfw" = effectiveDeepseekNsfwMode ? "nsfw" : "sfw";
      const res = await fetch("/api/prompt-enhancer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: basePrompt,
          mode,
          ageVerified18Plus,
          backend: dsBackend,
          targetArchitecture: activeModel?.name || "Flux.1 D",
          activeLoras: enabledLorasPayload,
          cameraContext: {
            cameraBody: cameraBodyId,
            lens: lensId,
            focalMm,
            aperture: apertureId,
            colorGrade: colorGradeId,
            cameraMove: cameraMoveId,
          },
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "DeepSeek prompt crafting failed");
      if (d.positivePrompt) setBasePrompt(d.positivePrompt);
      if (d.negativePrompt && activeModel?.params.some((p) => p.key === "negative_prompt")) {
        setParamValues((prev) => ({ ...prev, negative_prompt: d.negativePrompt }));
      }
      setStatusMsg(
        `DeepSeek Prompt Crafter (${d.backendUsed} · ${d.modelUsed} · ${d.mode.toUpperCase()}) enhanced prompt cleanly!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "DeepSeek prompt enhancement failed");
    } finally {
      setDsCrafting(false);
    }
  };

  const compiledPreview = useMemo(() => {
    if (!activeModel) return null;
    return compileCinemaPayload({
      modelId: activeModel.id,
      basePrompt,
      cameraBodyId,
      lensId,
      focalMm,
      apertureId,
      colorGradeId,
      cameraMoveId,
      params: paramValues,
      activeLoras: enabledLorasPayload,
    });
  }, [activeModel, basePrompt, cameraBodyId, lensId, focalMm, apertureId, colorGradeId, cameraMoveId, paramValues, enabledLorasPayload]);

  const attachElementToPrompt = (item: ElementItem) => {
    setBasePrompt((prev) => {
      if (prev.includes(item.name)) return prev;
      return `${prev.trim()} [${item.name}: ${item.promptCue.slice(0, 140)}]`.trim();
    });
    if (item.imagePath && activeModel) {
      const imgParam = activeModel.params.find((p) => p.kind === "image_ref");
      const multiParam = activeModel.params.find((p) => p.kind === "multi_image_ref");
      if (imgParam && !paramValues[imgParam.key]) {
        setParamValues((prev) => ({ ...prev, [imgParam.key]: item.imagePath }));
      } else if (multiParam) {
        const cur = Array.isArray(paramValues[multiParam.key]) ? (paramValues[multiParam.key] as string[]) : [];
        if (!cur.includes(item.imagePath) && cur.length < 4) {
          setParamValues((prev) => ({ ...prev, [multiParam.key]: [...cur, item.imagePath] }));
        }
      }
    }
    setStatusMsg(`Attached Soul Cast element "${item.name}".`);
  };

  const handleGenerate = async () => {
    if (!activeModel || !basePrompt.trim()) return;
    setBusyMsg(`Running ${activeModel.name}...`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/cinema-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          projectId,
          modelId: activeModel.id,
          basePrompt,
          cameraBodyId,
          lensId,
          focalMm,
          apertureId,
          colorGradeId,
          cameraMoveId,
          params: paramValues,
          activeLoras: enabledLorasPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Generation failed");
      if (data.history) setHistory(data.history);
      setStatusMsg(
        data.result?.status === "queued"
          ? `Dispatched to ${data.result.providerUsed} (Job ID: ${data.result.remoteJobId}).`
          : `Generated cleanly via ${data.result?.providerUsed} (${Math.round((data.result?.sizeBytes || 0) / 1024)} KB).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSendRenderToShowdown = async (item: RunCinemaGenerationResult) => {
    if (!item.relPath) return;
    setBusyMsg("Adding to Showdown Lab...");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/showdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          projectId,
          run: {
            id: `showdown-${item.id}`,
            title: `Cinema Studio · ${item.modelName}`,
            sceneSlug: "cinema-studio",
            description: item.compiledPrompt.slice(0, 220),
            createdAt: new Date().toISOString(),
            variants: [
              {
                id: item.id,
                label: `${item.modelName} (${item.providerUsed})`,
                workflow: "Cinema Studio API Hub",
                engine: item.providerUsed,
                controlMode: "Optics Rig + External API",
                videoPath: item.relPath,
                notes: item.compiledPrompt.slice(0, 160),
                score: 9,
              },
              {
                id: "baseline-mac-60s",
                label: "Baseline · 60s MacBook M5 Max Master",
                workflow: "Z-Image Q4 + LTX-2.3 MLX",
                engine: "Apple M5 Max MLX",
                controlMode: "Local Master",
                videoPath: `projects/${projectId}/motion_guides/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4`,
                notes: "Project reference baseline.",
                score: 8,
              },
            ],
          },
        }),
      });
      if (!res.ok) throw new Error("Failed adding to Showdown");
      setStatusMsg("Added render to Showdown Lab.");
      onNavigateStage("showdown");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed sending to Showdown");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleReverseEngineerAnalyze = async () => {
    setBusyMsg("Extracting shots, 12-frame contact sheet, color palette & workflow blueprint...");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let res: Response;
      if (revSourceKind === "upload" && revFile) {
        const fd = new FormData();
        fd.append("action", "analyze");
        fd.append("projectId", projectId);
        fd.append("file", revFile);
        if (revTitle) fd.append("title", revTitle);
        if (revNotes) fd.append("notes", revNotes);
        res = await fetch("/api/reverse-engineer-video", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/reverse-engineer-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "analyze",
            projectId,
            videoUrl: revSourceKind === "url" ? revVideoUrl : "",
            projectMediaPath: revSourceKind === "project" ? revProjectPath : "",
            title: revTitle,
            notes: revNotes,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Reverse engineering failed");
      setBlueprints(data.blueprints || []);
      if (data.blueprint?.id) setActiveBlueprintId(data.blueprint.id);
      setStatusMsg(
        `Deconstructed "${data.blueprint.title}" into ${data.blueprint.telemetry.shotCount} beats (${data.blueprint.telemetry.durationSec}s, ${data.blueprint.telemetry.aspectRatio}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reverse engineering failed");
    } finally {
      setBusyMsg(null);
    }
  };

  const activeBlueprint = useMemo(
    () => blueprints.find((b) => b.id === activeBlueprintId) || blueprints[0] || null,
    [blueprints, activeBlueprintId]
  );

  const loadRecipeIntoDirector = (r: WorkflowRecipe) => {
    setModality("video");
    setSelectedModelId(r.videoModelId);
    setCameraBodyId(r.defaultCameraBody);
    setLensId(r.defaultLens);
    setFocalMm(r.defaultFocalMm);
    setApertureId(r.defaultAperture);
    setColorGradeId(r.defaultGrade);
    setCameraMoveId(r.defaultMoveId);
    setBasePrompt(r.samplePrompt);
    setParamValues(r.defaultParams || {});
    setSubTab("director");
    setStatusMsg(`Loaded workflow recipe "${r.name}" into Cinema Director.`);
  };

  const loadBlueprintIntoDirector = (bp: ReverseEngineeredBlueprint) => {
    setModality("video");
    setSelectedModelId(bp.recommendedStack.videoModelId || "higgsfield-cinema-4");
    setCameraBodyId(bp.optics.cameraBodyId);
    setLensId(bp.optics.lensId);
    setFocalMm(bp.optics.focalMm);
    setApertureId(bp.optics.apertureId);
    setColorGradeId(bp.optics.colorGradeId);
    setCameraMoveId(bp.optics.primaryMoveId);
    setBasePrompt(bp.masterPrompt);
    setSubTab("director");
    setStatusMsg(`Loaded reverse-engineered blueprint "${bp.title}" into Cinema Director.`);
  };

  const saveBlueprintAsPreset = async (bp: ReverseEngineeredBlueprint) => {
    setBusyMsg("Saving blueprint as active Studio Preset...");
    try {
      const res = await fetch("/api/reverse-engineer-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_as_preset", projectId, blueprintId: bp.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed saving preset");
      setStatusMsg(`Saved "${data.preset.name}" as Active Studio Preset.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed saving preset");
    } finally {
      setBusyMsg(null);
    }
  };

  const exportBlueprintToCpp = async (bp: ReverseEngineeredBlueprint) => {
    setBusyMsg("Generating C++ 3D Motion Guide project...");
    try {
      const res = await fetch("/api/reverse-engineer-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "export_cpp_film", projectId, blueprintId: bp.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed exporting C++ film");
      if (onLaunchFilm && data.slug) onLaunchFilm(data.slug);
      onNavigateStage("motion_guide");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed exporting C++ film");
    } finally {
      setBusyMsg(null);
    }
  };

  const downloadComfyJson = (bp: ReverseEngineeredBlueprint) => {
    const blob = new Blob([JSON.stringify(bp.comfyWorkflowJson, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bp.id}_comfyui_workflow.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveRecipeAsActivePreset = async (r: WorkflowRecipe) => {
    setBusyMsg(`Activating "${r.name}"...`);
    try {
      const res = await fetch("/api/workflow-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          setActive: true,
          preset: {
            id: `preset-${r.id}`,
            name: r.name,
            tagline: r.tagline,
            useCppMotionGuide: true,
            useComfyUiPro: r.id !== "recipe-local-hybrid-free",
            targetEngine: r.videoModelId,
            productionFormat: r.format,
            defaultDurationSec: Number(r.defaultParams?.duration_sec || r.defaultParams?.duration || 5),
            captionStyle: r.captionStyle,
            negativePrompt: r.negativePrompt,
            cfg: r.cfg,
            controlWeight: r.controlWeight,
          },
        }),
      });
      if (!res.ok) throw new Error("Failed saving recipe preset");
      setStatusMsg(`Saved & activated "${r.name}" across Studio stages.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed activating recipe");
    } finally {
      setBusyMsg(null);
    }
  };

  const activeMvPlan = useMemo(
    () => mvPlans.find((p) => p.id === activeMvPlanId) || mvPlans[0] || null,
    [mvPlans, activeMvPlanId]
  );

  const handleAnalyzeMusicVideo = async () => {
    setBusyMsg("Analyzing beat energy curve, BPM drops & building synced music video storyboard...");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let res: Response;
      if (mvSourceKind === "upload" && mvFile) {
        const fd = new FormData();
        fd.append("action", "analyze_and_plan");
        fd.append("projectId", projectId);
        fd.append("styleId", mvStyleId);
        fd.append("title", mvTitle);
        fd.append("bpm", String(mvBpm || 0));
        fd.append("lyrics", mvLyrics);
        fd.append("file", mvFile);
        res = await fetch("/api/music-video", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/music-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "analyze_and_plan",
            projectId,
            styleId: mvStyleId,
            title: mvTitle,
            bpm: mvBpm,
            durationSec: mvDuration,
            lyrics: mvLyrics,
            projectAudioPath: mvSourceKind === "project" ? mvAudioPath : "",
          }),
        });
      }
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Music video analysis failed");
      setMvPlans(data.plans || []);
      if (data.plan?.id) setActiveMvPlanId(data.plan.id);
      setStatusMsg(
        `Built beat-synced music video "${data.plan.title}" (${data.plan.bpm} BPM · ${data.plan.shots.length} beat cuts).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Music video analysis failed");
    } finally {
      setBusyMsg(null);
    }
  };

  const loadMusicShotInDirector = (sh: MusicVideoShot, plan: MusicVideoPlan) => {
    setModality("video");
    setSelectedModelId("higgsfield-cinema-4");
    setCameraBodyId(plan.optics.cameraBodyId);
    setLensId(plan.optics.lensId);
    setFocalMm(sh.lensMm >= 80 ? "85mm" : sh.lensMm <= 26 ? "24mm" : sh.lensMm === 50 ? "50mm" : "35mm");
    setApertureId(plan.optics.apertureId);
    setColorGradeId(plan.optics.colorGradeId);
    setCameraMoveId(sh.cameraMoveId);
    setBasePrompt(sh.videoPrompt);
    setParamValues({ duration_sec: sh.durationSec <= 5 ? "5" : "10", aspect_ratio: plan.optics.aspectRatio, include_audio: false });
    setSubTab("director");
    setStatusMsg(`Loaded Beat #${sh.shotNumber} (${sh.sectionName} · ${sh.cameraMoveName}) into Cinema Director.`);
  };

  const generateSongInDirector = (plan: MusicVideoPlan) => {
    setModality("music");
    setSelectedModelId("suno-v5");
    setBasePrompt(plan.sunoPrompt);
    setParamValues({ style_tags: plan.sunoPrompt, make_instrumental: !mvLyrics.trim(), lyrics: mvLyrics });
    setSubTab("director");
    setStatusMsg(`Loaded ${plan.styleName} score prompt into Suno / Lyria Music Studio.`);
  };

  const handleBuildMusicTimeline = async (plan: MusicVideoPlan) => {
    setBusyMsg("Creating beat-marked Music Video timeline in Video Editor...");
    try {
      const res = await fetch("/api/music-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "build_timeline", projectId, planId: plan.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed building timeline");
      setStatusMsg("Beat-synced music video timeline created! Opening Video Editor...");
      onNavigateStage("timeline");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed building timeline");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleExportMusicCpp = async (plan: MusicVideoPlan) => {
    setBusyMsg("Exporting beat-locked C++ 3D Motion Guide film...");
    try {
      const res = await fetch("/api/music-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "export_cpp_film", projectId, planId: plan.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed exporting C++ film");
      if (onLaunchFilm && data.slug) onLaunchFilm(data.slug);
      onNavigateStage("motion_guide");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed exporting C++ film");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleLaunchArchetype = async (arch: ChannelArchetype) => {
    setLaunchingArchId(arch.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: arch.sampleTitle,
          genre: arch.genre,
          logline: arch.tagline,
          aspectRatio: arch.aspectRatio,
          visualStyleGuide: arch.visualStyleGuide,
          initialStage: arch.recommendedStage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed launching channel");
      router.push(`/projects/${data.project.id}?stage=${arch.recommendedStage}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed launching channel");
      setLaunchingArchId(null);
    }
  };

  const renderParamInput = (p: ModelParamSpec) => {
    const val = paramValues[p.key] ?? p.default;
    const inputId = `cs-param-${p.key}`;

    if (p.kind === "select") {
      return (
        <select
          id={inputId}
          aria-label={p.label}
          value={String(val)}
          onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: e.target.value }))}
          className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
        >
          {(p.options || []).map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    if (p.kind === "slider") {
      const num = Number(val ?? p.default);
      return (
        <div className="flex items-center gap-2.5">
          <input
            id={inputId}
            aria-label={p.label}
            type="range"
            min={p.min ?? 0}
            max={p.max ?? 1}
            step={p.step ?? 0.05}
            value={num}
            onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: Number(e.target.value) }))}
            className="h-1.5 flex-1 accent-[#C84B31]"
          />
          <span className="w-12 text-right font-mono text-[11px] font-semibold text-[#161614]">
            {num}
          </span>
        </div>
      );
    }

    if (p.kind === "toggle") {
      const checked = Boolean(val);
      return (
        <button
          id={inputId}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={p.label}
          onClick={() => setParamValues((prev) => ({ ...prev, [p.key]: !checked }))}
          className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
            checked
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55]"
          }`}
        >
          {checked ? "Enabled" : "Disabled"}
        </button>
      );
    }

    if (p.kind === "number") {
      return (
        <input
          id={inputId}
          aria-label={p.label}
          type="number"
          min={p.min}
          max={p.max}
          step={p.step ?? 1}
          value={Number(val ?? p.default)}
          onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: Number(e.target.value) }))}
          className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
        />
      );
    }

    if (p.kind === "image_ref") {
      const allImgs = [
        ...elements.diskImages.map((d) => ({ label: d.label, value: d.relPath })),
        ...elements.characters.filter((c) => c.imagePath).map((c) => ({ label: `Char · ${c.name}`, value: c.imagePath })),
        ...elements.locations.filter((l) => l.imagePath).map((l) => ({ label: `Loc · ${l.name}`, value: l.imagePath })),
      ];
      return (
        <div className="space-y-1.5">
          <select
            aria-label={`Choose ${p.label} from project`}
            value={typeof val === "string" && allImgs.some((i) => i.value === val) ? val : ""}
            onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: e.target.value }))}
            className="w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] text-[#161614]"
          >
            <option value="">None / Select project image...</option>
            {allImgs.map((img) => (
              <option key={img.value} value={img.value}>
                {img.label}
              </option>
            ))}
          </select>
          <input
            id={inputId}
            aria-label={p.label}
            type="text"
            value={String(val || "")}
            onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: e.target.value }))}
            placeholder="Or paste HTTPS image URL or projects/... path"
            className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 font-mono text-[11px] text-[#161614]"
          />
        </div>
      );
    }

    if (p.kind === "multi_image_ref") {
      const list = Array.isArray(val) ? (val as string[]) : [];
      const addable = [
        ...elements.diskImages.map((d) => ({ label: d.label, value: d.relPath })),
        ...elements.characters.filter((c) => c.imagePath).map((c) => ({ label: `Char · ${c.name}`, value: c.imagePath })),
      ];
      return (
        <div className="space-y-1.5">
          <select
            aria-label={`Add reference to ${p.label}`}
            value=""
            onChange={(e) => {
              const picked = e.target.value;
              if (picked && !list.includes(picked)) {
                setParamValues((prev) => ({ ...prev, [p.key]: [...list, picked] }));
              }
            }}
            className="w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] text-[#161614]"
          >
            <option value="">+ Add Soul Sheet / Keyframe ({list.length} selected)...</option>
            {addable.map((img) => (
              <option key={img.value} value={img.value}>
                {img.label}
              </option>
            ))}
          </select>
          {list.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {list.map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() =>
                    setParamValues((prev) => ({
                      ...prev,
                      [p.key]: list.filter((x) => x !== rel),
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-0.5 text-[10px] text-[#161614] hover:border-[#C84B31]"
                >
                  <span className="max-w-[140px] truncate">{rel.split("/").pop()}</span>
                  <X className="h-3 w-3 text-[#C84B31]" />
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (p.kind === "textarea") {
      return (
        <textarea
          id={inputId}
          aria-label={p.label}
          rows={3}
          value={String(val || "")}
          onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: e.target.value }))}
          placeholder={p.placeholder || ""}
          className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
        />
      );
    }

    return (
      <input
        id={inputId}
        aria-label={p.label}
        type="text"
        value={String(val || "")}
        onChange={(e) => setParamValues((prev) => ({ ...prev, [p.key]: e.target.value }))}
        placeholder={p.placeholder || ""}
        className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
      />
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-[#5E5C55]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#C84B31]" />
        Loading Cinema Studio &amp; External AI Model Hub...
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[#161614]">
      {/* Header Banner */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <Aperture className="h-3.5 w-3.5" />
              <span>Cinema Studio &amp; Universal External API Hub</span>
              <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-[#161614]">
                {models.length} Models · Video · Image · Music · Voice · Lip-Sync
              </span>
            </div>
            <h2 className="font-editorial text-2xl font-normal text-[#161614]">
              Higgsfield Cinema Controls, Reverse-Engineered AI Workflows &amp; Multi-Model APIs
            </h2>
            <p className="max-w-3xl text-xs leading-relaxed text-[#5E5C55]">
              Direct shots with optical camera rigs, Soul Cast identity locking, and 24 motion presets across Higgsfield Cinema 4, Veo 3.1, Kling 2.6/Elements, Seedance 2.5, Runway Gen-4.5, Sora 2, FLUX Kontext, Imagen 4, Ideogram v3, Lyria 3.5, Suno v5, ElevenLabs v3, or local $0 Mac/RTX workers—plus reverse-engineer any AI video into a runnable Studio pipeline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#C84B31]" />
              Configure API Keys
            </button>
            <button
              type="button"
              onClick={() => onNavigateStage("showdown")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-2 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <Trophy className="h-3.5 w-3.5 text-[#C84B31]" />
              Showdown
            </button>
          </div>
        </div>

        {/* Sub-tab switcher */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F0EDE6] pt-4">
          {(
            [
              ["director", "Cinema Director & API Hub", Sliders],
              ["music_video", `Music Video (RAVNIR Beat-Sync)`, Music],
              ["reverse", `Reverse-Engineer Video (${blueprints.length})`, FlaskConical],
              ["recipes", `Workflow Recipes (${recipes.length})`, Layers],
              ["channel_types", `Channel & Video Types (${channelArchetypes.length})`, Tv],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                subTab === id
                  ? "border-[#161614] bg-[#161614] text-white"
                  : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {busyMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
          {busyMsg}
        </div>
      )}
      {statusMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} aria-label="Dismiss status">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center justify-between rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-2.5 text-xs text-[#9E2A1C]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ==================== SUB-TAB 1: CINEMA DIRECTOR & API HUB ==================== */}
      {subTab === "director" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left 8 cols: Modality, Optics, Camera Moves, Prompt, Soul Cast */}
          <div className="space-y-4 xl:col-span-8">
            {/* Modality & Model Picker */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["video", "Video Engines", Video],
                      ["image", "Image Plates", ImageIcon],
                      ["music", "Music & SFX", Music],
                      ["voice", "Voice Actors", Mic],
                      ["lipsync", "Lip-Sync", Film],
                    ] as const
                  ).map(([mId, lbl, MIcon]) => (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => selectModality(mId)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                        modality === mId
                          ? "border-[#C84B31] bg-[#FDF6F4] text-[#C84B31]"
                          : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:border-[#161614]"
                      }`}
                    >
                      <MIcon className="h-3.5 w-3.5" />
                      {lbl}
                    </button>
                  ))}
                </div>
                {activeModel && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                      isModelReady(activeModel)
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {isModelReady(activeModel) ? "API READY" : "ADD API KEY IN MODELS"} · {activeModel.costEstimate}
                  </span>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {modalityModels.map((m) => {
                  const selected = activeModel?.id === m.id;
                  const ready = isModelReady(m);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => selectModel(m.id)}
                      className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                        selected
                          ? "border-[#161614] bg-[#FAF9F5] ring-1 ring-[#161614]"
                          : "border-[#E5E2DA] bg-white hover:border-[#8A877E]"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="truncate text-xs font-semibold text-[#161614]">
                          {m.name}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                            ready
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-[#EFECE6] text-[#5E5C55]"
                          }`}
                        >
                          {ready ? "READY" : m.provider.toUpperCase()}
                        </span>
                      </div>
                      <span className="mt-0.5 text-[10px] font-medium text-[#C84B31]">
                        {m.badge} · {m.vendor}
                      </span>
                      <span className="mt-1 line-clamp-2 text-[10px] text-[#5E5C55]">
                        {m.tagline}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Higgsfield Cinema Optics & Camera Rig (Video / Image modalities) */}
            {(modality === "video" || modality === "image") && (
              <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                    <Camera className="h-3.5 w-3.5 text-[#C84B31]" />
                    Optical Cinema Rig &amp; Grading (Higgsfield Cinema Studio 4.0)
                  </h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-5">
                  <div>
                    <label htmlFor="cs-camera-body" className="mb-1 block text-[10px] font-semibold text-[#5E5C55]">
                      Camera Body
                    </label>
                    <select
                      id="cs-camera-body"
                      aria-label="Camera Body"
                      value={cameraBodyId}
                      onChange={(e) => setCameraBodyId(e.target.value)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#161614]"
                    >
                      {cameraBodies.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cs-lens" className="mb-1 block text-[10px] font-semibold text-[#5E5C55]">
                      Lens Glass
                    </label>
                    <select
                      id="cs-lens"
                      aria-label="Lens Glass"
                      value={lensId}
                      onChange={(e) => setLensId(e.target.value)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#161614]"
                    >
                      {lensFamilies.map((l) => (
                        <option key={l.id} value={l.id}>{l.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cs-focal" className="mb-1 block text-[10px] font-semibold text-[#5E5C55]">
                      Focal Length
                    </label>
                    <select
                      id="cs-focal"
                      aria-label="Focal Length"
                      value={focalMm}
                      onChange={(e) => setFocalMm(e.target.value)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#161614]"
                    >
                      {focalLengths.map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cs-aperture" className="mb-1 block text-[10px] font-semibold text-[#5E5C55]">
                      Aperture
                    </label>
                    <select
                      id="cs-aperture"
                      aria-label="Aperture"
                      value={apertureId}
                      onChange={(e) => setApertureId(e.target.value)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#161614]"
                    >
                      {apertures.map((a) => (
                        <option key={a.id} value={a.id}>{a.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cs-grade" className="mb-1 block text-[10px] font-semibold text-[#5E5C55]">
                      Color Grade LUT
                    </label>
                    <select
                      id="cs-grade"
                      aria-label="Color Grade LUT"
                      value={colorGradeId}
                      onChange={(e) => setColorGradeId(e.target.value)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1.5 text-xs text-[#161614]"
                    >
                      {colorGrades.map((g) => (
                        <option key={g.id} value={g.id}>{g.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 24 Higgsfield Camera Motion Presets */}
                {modality === "video" && (
                  <div className="space-y-2 border-t border-[#F0EDE6] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#161614]">
                        Camera Movement Presets ({cameraMoves.length} Higgsfield Rigs)
                      </span>
                      <div className="flex gap-1">
                        {(["All", "Action", "Hero", "Narrative", "Aerial"] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setMoveCategoryFilter(cat)}
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              moveCategoryFilter === cat
                                ? "bg-[#161614] text-white"
                                : "bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
                      {cameraMoves
                        .filter((m) => moveCategoryFilter === "All" || m.category === moveCategoryFilter)
                        .map((mv) => (
                          <button
                            key={mv.id}
                            type="button"
                            onClick={() => setCameraMoveId(mv.id)}
                            className={`rounded-md border p-2 text-left transition ${
                              cameraMoveId === mv.id
                                ? "border-[#C84B31] bg-[#FDF6F4]"
                                : "border-[#E5E2DA] bg-[#FAF9F5] hover:border-[#8A877E]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-[11px] font-semibold text-[#161614]">
                                {mv.name}
                              </span>
                            </div>
                            <span className="mt-0.5 block truncate text-[9px] text-[#5E5C55]">
                              {mv.category} · {mv.description}
                            </span>
                          </button>
                        ))}
                    </div>

                    {/* Visual Camera Move + Realm/Place Preview Stage */}
                    {(() => {
                      const activeMove = cameraMoves.find((m) => m.id === cameraMoveId) || cameraMoves[0];
                      const moveAnim = CAMERA_MOVE_ANIM_MAP[cameraMoveId] || {
                        motionClass: "mt-anim-push",
                        hudLabel: activeMove?.name || "CAMERA MOTION",
                        samplePlaceId: selectedPlaceId,
                      };
                      const activePlace: StudioPlaceSpec =
                        STUDIO_PLACES.find((p) => p.id === selectedPlaceId) || STUDIO_PLACES[0];
                      return (
                        <div className="mt-3 grid gap-3 border-t border-[#F0EDE6] pt-3 md:grid-cols-12 items-center">
                          <div className="md:col-span-4 overflow-hidden rounded-lg border border-[#E5E2DA]">
                            <StudioVisualMedia
                              r2Key={activePlace.r2Key}
                              videoR2Key={activePlace.videoR2Key}
                              motionClass={moveAnim.motionClass}
                              alt={`${activeMove?.name || "Camera Move"} at ${activePlace.name}`}
                              heightClass="h-24"
                              hudBadge={moveAnim.hudLabel}
                              rightBadge={focalMm}
                            />
                          </div>
                          <div className="md:col-span-8 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                              <span>Iconic Place / Setting Plate ({activePlace.name.split("—")[0].trim()})</span>
                              <span className="font-mono text-[#C84B31]">{activePlace.recommendedLens}</span>
                            </div>
                            <div className="flex gap-1.5 overflow-x-auto pb-1">
                              {STUDIO_PLACES.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPlaceId(pl.id);
                                    setColorGradeId(pl.colorGradeId);
                                    setBasePrompt((prev) =>
                                      prev.includes(pl.name.split("—")[0].trim())
                                        ? prev
                                        : `${pl.atmospherePrompt} ${prev}`.trim()
                                    );
                                  }}
                                  className={`shrink-0 overflow-hidden rounded-md border text-left transition w-24 ${
                                    pl.id === selectedPlaceId
                                      ? "border-[#C84B31] ring-1 ring-[#C84B31]"
                                      : "border-[#E5E2DA] opacity-85 hover:opacity-100"
                                  }`}
                                >
                                  <StudioVisualMedia
                                    r2Key={pl.r2Key}
                                    motionClass={pl.motionClass}
                                    alt={pl.name}
                                    heightClass="h-10"
                                  />
                                  <div className="truncate bg-[#FAF9F5] px-1.5 py-0.5 text-[9px] font-semibold text-[#161614]">
                                    {pl.name.split("—")[0].trim()}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* Active LoRA Stack Bar (Civitai / HF / ComfyUI) */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-3.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                    <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
                    Active LoRA Stack ({activeLoras.filter((l) => l.enabled).length}/{activeLoras.length})
                  </span>
                  {activeLoras.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => toggleActiveLora(l.id)}
                      title="Click to toggle LoRA on/off for this shot"
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        l.enabled
                          ? "border-[#C84B31] bg-[#FDF6F4] text-[#161614]"
                          : "border-[#E5E2DA] bg-[#FAF9F6] text-[#8A877E] line-through"
                      }`}
                    >
                      <span>{l.name}</span>
                      <span className="font-mono text-[10px] text-[#C84B31]">:{l.weight}</span>
                      {l.nsfw && (
                        <span className="rounded bg-[#161614] px-1 text-[9px] font-bold text-white">
                          18+
                        </span>
                      )}
                    </button>
                  ))}
                  {activeLoras.length === 0 && (
                    <span className="text-xs text-[#8A877E]">
                      No active LoRAs stacked yet — search Civitai, Hugging Face &amp; more.
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateStage("lora_manager")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#161614] hover:border-[#C84B31]"
                >
                  <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
                  Browse Civitai &amp; Manage LoRAs
                </button>
              </div>
            </div>

            {/* Soul Cast / Elements Bar & Prompt Composer */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                    Soul Cast &amp; Story Elements (1-Click Continuity Inject)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...elements.characters.slice(0, 8), ...elements.locations.slice(0, 4), ...elements.props.slice(0, 3)].map(
                    (el) => (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => attachElementToPrompt(el)}
                        className="rounded-full border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31] hover:bg-[#FDF6F4]"
                      >
                        + {el.name}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Codex & DeepSeek AI Uncensored & Cinema Prompt Crafter */}
              <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#161614]">
                      <Bot className="h-3.5 w-3.5 text-[#C84B31]" />
                      Codex &amp; DeepSeek Prompt Crafter
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        effectiveDeepseekNsfwMode
                          ? "bg-[#9E2A1C] text-white"
                          : "border border-[#E5E2DA] bg-white text-[#5E5C55]"
                      }`}
                    >
                      {effectiveDeepseekNsfwMode ? (
                        <>
                          <ShieldAlert className="h-3 w-3" /> 18+ NSFW Uncensored Mode
                        </>
                      ) : (
                        "Cinema SFW Mode"
                      )}
                    </span>
                    {ageVerified18Plus && (
                      <button
                        type="button"
                        onClick={() => setDsForceNsfw((v) => !v)}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31] ${
                          dsForceNsfw
                            ? "border-[#9E2A1C] bg-[#FDF2F0] text-[#9E2A1C]"
                            : "border-[#E5E2DA] bg-white text-[#5E5C55] hover:border-[#161614]"
                        }`}
                      >
                        18+ Uncensored: {dsForceNsfw ? "ON" : "AUTO"}
                      </button>
                    )}
                    {!ageVerified18Plus && (
                      <button
                        type="button"
                        onClick={() => onNavigateStage("lora_manager")}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-0.5 text-[10px] font-medium text-[#5E5C55] hover:border-[#C84B31]"
                      >
                        <Lock className="h-2.5 w-2.5" /> Verify 18+ in Models &amp; LoRAs
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono text-[#5E5C55]">
                      {promptEngineStatus.codexAvailable ? "Codex CLI Ready · " : ""}
                      {promptEngineStatus.deepseekConfigured
                        ? "DeepSeek API Ready"
                        : promptEngineStatus.ollamaAvailable
                          ? `Local Ollama Ready (${promptEngineStatus.preferredOllamaModel})`
                          : "Add DEEPSEEK_API_KEY"}
                    </span>
                    {!promptEngineStatus.deepseekConfigured && (
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#161614] hover:border-[#C84B31]"
                      >
                        <KeyRound className="h-2.5 w-2.5 text-[#C84B31]" /> DeepSeek Key
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <label
                      htmlFor="cs-deepseek-backend"
                      className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]"
                    >
                      Codex / DeepSeek Prompt Engine
                    </label>
                    <select
                      id="cs-deepseek-backend"
                      aria-label="Codex or DeepSeek Prompt Engine"
                      value={dsBackend}
                      onChange={(e) => setDsBackend(e.target.value as typeof dsBackend)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                    >
                      <option value="auto">Auto (DeepSeek API -&gt; Codex CLI -&gt; Local Ollama)</option>
                      <option value="codex">OpenAI Codex Subscription (CLI · $0)</option>
                      <option value="deepseek">DeepSeek Chat API (deepseek-chat)</option>
                      <option value="deepseek_r1">DeepSeek R1 Reasoner (deepseek-reasoner)</option>
                      <option value="ollama">Local Ollama Uncensored ({promptEngineStatus.preferredOllamaModel || "local"})</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleCraftWithDeepSeek}
                    disabled={dsCrafting || !basePrompt.trim()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                  >
                    {dsCrafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#C84B31]" />}
                    Craft / Enhance with {dsBackend === "codex" ? "Codex" : "DeepSeek / AI"}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="cs-director-prompt" className="mb-1 block text-xs font-semibold text-[#161614]">
                  {modality === "voice"
                    ? "Spoken Script / Dialogue Line"
                    : modality === "music"
                      ? "Music Score / Arrangement / Sound Effect Prompt"
                      : "Director Action & Scene Prompt"}
                </label>
                <textarea
                  id="cs-director-prompt"
                  aria-label="Director Action and Scene Prompt"
                  rows={3}
                  value={basePrompt}
                  onChange={(e) => setBasePrompt(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#161614] focus:bg-white"
                />
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EDE6] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPayloadJson((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                  >
                    <Code2 className="h-3.5 w-3.5 text-[#C84B31]" />
                    {showPayloadJson ? "Hide API JSON" : "Inspect API Payload JSON"}
                  </button>
                  {!isModelReady(activeModel) && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Add {activeModel?.provider.toUpperCase()} Key
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={Boolean(busyMsg) || !basePrompt.trim()}
                  className="inline-flex items-center gap-2 rounded-md bg-[#C84B31] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
                >
                  {busyMsg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  Generate with {activeModel?.name.split("·")[0].trim()}
                </button>
              </div>

              {showPayloadJson && compiledPreview && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#161614] p-3 text-[11px] text-[#F6F5F1]">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-mono text-[#E6A48C]">
                      POST {compiledPreview.endpointUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          JSON.stringify(compiledPreview.requestBody, null, 2)
                        );
                        setCopiedPayload(true);
                        setTimeout(() => setCopiedPayload(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-white/20 px-2 py-0.5 text-[10px] hover:bg-white/10"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedPayload ? "Copied" : "Copy JSON"}
                    </button>
                  </div>
                  <pre className="max-h-56 overflow-auto font-mono text-[10px] leading-relaxed text-[#E5E2DA]">
                    {JSON.stringify(compiledPreview.requestBody, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Right 4 cols: Dynamic Model Variables Inspector + Output Gallery */}
          <div className="space-y-4 xl:col-span-4">
            {activeModel && (
              <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-[#F0EDE6] pb-2.5">
                  <div>
                    <div className="text-xs font-semibold text-[#161614]">
                      Model API Variables
                    </div>
                    <div className="text-[10px] text-[#5E5C55]">
                      {activeModel.name} · {activeModel.params.length} parameters
                    </div>
                  </div>
                  <span className="rounded bg-[#FAF9F5] px-2 py-0.5 font-mono text-[10px] text-[#5E5C55]">
                    {activeModel.provider}
                  </span>
                </div>

                <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {activeModel.params.map((p) => (
                    <div key={p.key} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`cs-param-${p.key}`}
                          className="text-[11px] font-semibold text-[#161614]"
                        >
                          {p.label}
                        </label>
                        <span className="font-mono text-[9px] text-[#8A877E]">{p.key}</span>
                      </div>
                      {renderParamInput(p)}
                      <p className="text-[10px] text-[#8A877E]">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Cinema Studio Outputs */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                  Recent Studio Renders ({history.length})
                </h3>
              </div>
              {history.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8A877E]">
                  Run any local or external API model above to preview, compare in Showdown, or add to Video Editor.
                </p>
              ) : (
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {history.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#161614]">
                            {item.modelName}
                          </div>
                          <div className="text-[10px] text-[#5E5C55]">
                            {item.providerUsed} · {item.modality} ·{" "}
                            {item.status === "queued"
                              ? `Queued (${item.remoteJobId})`
                              : `${Math.round((item.sizeBytes || 0) / 1024)} KB`}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete render ${item.modelName}`}
                          onClick={async () => {
                            const r = await fetch("/api/cinema-studio", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "delete_render", projectId, renderId: item.id }),
                            });
                            const d = await r.json();
                            if (d.history) setHistory(d.history);
                          }}
                          className="rounded p-1 text-[#8A877E] hover:text-[#C84B31]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {item.relPath && (item.modality === "voice" || item.modality === "music") && (
                        <audio
                          controls
                          preload="none"
                          src={`/api/media/${item.relPath}`}
                          className="mt-2 h-8 w-full"
                        />
                      )}
                      {item.relPath && (item.modality === "video" || item.modality === "lipsync") && (
                        <video
                          controls
                          preload="metadata"
                          src={`/api/media/${item.relPath}`}
                          className="mt-2 aspect-video w-full rounded bg-black"
                        />
                      )}
                      {item.relPath && item.modality === "image" && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxMedia({
                              src: `/api/media/${item.relPath}`,
                              title: item.modelName,
                              kind: "image",
                            })
                          }
                          className="mt-2 block w-full overflow-hidden rounded border border-[#E5E2DA]"
                        >
                          <img
                            src={`/api/media/${item.relPath}`}
                            alt={item.modelName}
                            className="aspect-video w-full object-cover"
                          />
                        </button>
                      )}

                      {item.relPath && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(item.modality === "video" || item.modality === "lipsync") && (
                            <button
                              type="button"
                              onClick={() => handleSendRenderToShowdown(item)}
                              className="rounded border border-[#E5E2DA] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#161614] hover:border-[#C84B31]"
                            >
                              Send to Showdown
                            </button>
                          )}
                          <a
                            href={`/api/media/${item.relPath}`}
                            download
                            className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-0.5 text-[10px] font-medium text-[#5E5C55] hover:border-[#161614]"
                          >
                            <Download className="h-2.5 w-2.5" />
                            Save File
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 2: REVERSE-ENGINEER ANY AI VIDEO ==================== */}
      {subTab === "reverse" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left 4 cols: Input & Saved Blueprints */}
          <div className="space-y-4 xl:col-span-4">
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                <FlaskConical className="h-3.5 w-3.5 text-[#C84B31]" />
                Reverse-Engineer Any AI Video
              </h3>
              <p className="text-[11px] leading-relaxed text-[#5E5C55]">
                Feed any AI video (upload, YouTube/TikTok/X/Higgsfield URL, or local project master). MovieTime extracts exact scene cuts, 12-frame contact sheet, color LUT palette, camera rigs &amp; runnable multi-model prompts.
              </p>

              <div className="flex gap-1.5">
                {(
                  [
                    ["project", "Project Video"],
                    ["url", "Video URL"],
                    ["upload", "Upload MP4"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRevSourceKind(k)}
                    className={`flex-1 rounded-md border py-1.5 text-[11px] font-semibold ${
                      revSourceKind === k
                        ? "border-[#161614] bg-[#161614] text-white"
                        : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {revSourceKind === "project" && (
                <div>
                  <label htmlFor="rev-project-select" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    Select Project Video
                  </label>
                  <select
                    id="rev-project-select"
                    aria-label="Select Project Video to reverse engineer"
                    value={revProjectPath}
                    onChange={(e) => setRevProjectPath(e.target.value)}
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                  >
                    {projectVideos.map((v) => (
                      <option key={v.relPath} value={v.relPath}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {revSourceKind === "url" && (
                <div>
                  <label htmlFor="rev-url-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    AI Video URL (YouTube / X / TikTok / Direct MP4)
                  </label>
                  <input
                    id="rev-url-input"
                    aria-label="AI Video URL"
                    type="url"
                    value={revVideoUrl}
                    onChange={(e) => setRevVideoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
              )}

              {revSourceKind === "upload" && (
                <div>
                  <label htmlFor="rev-file-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    Upload Local Video File
                  </label>
                  <label
                    htmlFor="rev-file-input"
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#C84B31] bg-[#FDF6F4] p-4 text-xs font-medium text-[#161614]"
                  >
                    <Upload className="h-4 w-4 text-[#C84B31]" />
                    {revFile ? revFile.name : "Choose MP4 / MOV / WEBM..."}
                  </label>
                  <input
                    id="rev-file-input"
                    aria-label="Upload Video File"
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm"
                    className="hidden"
                    onChange={(e) => setRevFile(e.target.files?.[0] || null)}
                  />
                </div>
              )}

              <div>
                <label htmlFor="rev-title-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                  Blueprint Name (Optional)
                </label>
                <input
                  id="rev-title-input"
                  aria-label="Blueprint Name"
                  type="text"
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                  placeholder="e.g. Higgsfield Dragon Duel Reference"
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                />
              </div>

              <div>
                <label htmlFor="rev-notes-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                  Director Focus Notes (Optional)
                </label>
                <input
                  id="rev-notes-input"
                  aria-label="Director Focus Notes"
                  type="text"
                  value={revNotes}
                  onChange={(e) => setRevNotes(e.target.value)}
                  placeholder="e.g. Match camera push & fire rim lighting"
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                />
              </div>

              <button
                type="button"
                onClick={handleReverseEngineerAnalyze}
                disabled={Boolean(busyMsg)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#C84B31] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
              >
                {busyMsg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                Deconstruct Video &amp; Build Workflow
              </button>
            </div>

            {/* Saved Blueprints List */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                Saved Workflow Blueprints ({blueprints.length})
              </h3>
              {blueprints.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#8A877E]">
                  No blueprints yet. Analyze any video above to generate a complete workflow.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {blueprints.map((bp) => (
                    <div
                      key={bp.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                        activeBlueprint?.id === bp.id
                          ? "border-[#161614] bg-[#FAF9F5]"
                          : "border-[#E5E2DA] bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveBlueprintId(bp.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-semibold text-[#161614]">{bp.title}</div>
                        <div className="text-[10px] text-[#5E5C55]">
                          {bp.telemetry.shotCount} beats · {bp.telemetry.durationSec}s · {bp.telemetry.aspectRatio}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete blueprint ${bp.title}`}
                        onClick={async () => {
                          const r = await fetch("/api/reverse-engineer-video", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "delete", projectId, blueprintId: bp.id }),
                          });
                          const d = await r.json();
                          if (d.blueprints) setBlueprints(d.blueprints);
                        }}
                        className="rounded p-1 text-[#8A877E] hover:text-[#C84B31]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 8 cols: Full Reverse-Engineered Blueprint */}
          <div className="space-y-4 xl:col-span-8">
            {!activeBlueprint ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E2DA] bg-white py-20 text-center">
                <FlaskConical className="mb-2 h-7 w-7 text-[#C84B31]" />
                <div className="text-sm font-semibold text-[#161614]">
                  Select or Analyze an AI Video
                </div>
                <p className="mt-1 max-w-md text-xs text-[#5E5C55]">
                  Pick a project video, paste any URL, or upload an MP4 on the left to extract shot cuts, camera grammar, palette swatches, audio specs, and exportable ComfyUI / C++ 3D / Cinema Studio workflows.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeBlueprint.platformFingerprint.analysisMode === "telemetry_deterministic" && (
                  <p className="rounded-md border border-[#E5E2DA] bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                    No AI model looked at this video. The size, cuts, loudness and colours are measured. The lenses, camera moves, prompts, music and voice below are standard suggestions, not what this video used. The{" "}
                    <button type="button" onClick={() => onNavigateStage("trend_lab")} className="font-semibold underline">
                      Trend Lab
                    </button>{" "}
                    takes a video apart without filling gaps.
                  </p>
                )}
                {/* Action Header + Palette + 12-Frame Sheet */}
                <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
                        {activeBlueprint.platformFingerprint.likelyEngine}
                      </div>
                      <h3 className="font-editorial text-xl text-[#161614]">
                        {activeBlueprint.title}
                      </h3>
                      <p className="text-xs text-[#5E5C55]">
                        {activeBlueprint.telemetry.width}×{activeBlueprint.telemetry.height} ({activeBlueprint.telemetry.aspectRatio}) · {activeBlueprint.telemetry.fps}fps · {activeBlueprint.telemetry.durationSec}s · {activeBlueprint.telemetry.shotCount} shots (ASL {activeBlueprint.telemetry.avgShotDurationSec}s) · Audio: {activeBlueprint.telemetry.hasAudio ? `${activeBlueprint.telemetry.meanVolumeDb} dB` : "Silent"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadBlueprintIntoDirector(activeBlueprint)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31]"
                      >
                        <Sliders className="h-3.5 w-3.5" />
                        Load in Director
                      </button>
                      <button
                        type="button"
                        onClick={() => saveBlueprintAsPreset(activeBlueprint)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                      >
                        Save Studio Preset
                      </button>
                      <button
                        type="button"
                        onClick={() => exportBlueprintToCpp(activeBlueprint)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                      >
                        Export C++ 3D Film
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadComfyJson(activeBlueprint)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                      >
                        <GitBranch className="h-3.5 w-3.5 text-[#C84B31]" />
                        ComfyUI JSON
                      </button>
                    </div>
                  </div>

                  {/* 12-Frame Contact Sheet + Color Swatches */}
                  <div className="grid gap-4 md:grid-cols-12">
                    <div className="md:col-span-8">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxMedia({
                            src: `/api/media/${activeBlueprint.contactSheetRelPath}`,
                            title: `${activeBlueprint.title} — 12-Frame Forensic Strip`,
                            kind: "image",
                          })
                        }
                        className="block w-full overflow-hidden rounded-lg border border-[#E5E2DA]"
                      >
                        <img
                          src={`/api/media/${activeBlueprint.contactSheetRelPath}`}
                          alt={`Contact sheet for ${activeBlueprint.title}`}
                          className="w-full object-cover"
                        />
                      </button>
                    </div>
                    <div className="space-y-3 md:col-span-4">
                      <div>
                        <div className="mb-1.5 text-[11px] font-semibold text-[#161614]">
                          Extracted Color LUT Palette
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {activeBlueprint.paletteHexes.map((hex) => (
                            <div key={hex} className="text-center">
                              <div
                                className="h-8 w-full rounded border border-[#E5E2DA]"
                                style={{ backgroundColor: hex }}
                              />
                              <span className="mt-0.5 block font-mono text-[9px] text-[#5E5C55]">
                                {hex}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 text-[11px] space-y-1">
                        <div><strong>Lighting:</strong> {activeBlueprint.platformFingerprint.lightingStyle}</div>
                        <div><strong>Camera Language:</strong> {activeBlueprint.platformFingerprint.cameraLanguage}</div>
                        <div><strong>Audio Blueprint:</strong> {activeBlueprint.audioBlueprint.musicPrompt}</div>
                        <div><strong>Stack:</strong> {activeBlueprint.recommendedStack.imageModelId} → {activeBlueprint.recommendedStack.videoModelId}</div>
                      </div>
                    </div>
                  </div>

                  {/* Reconstructed Shot-by-Shot Storyboard Table */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                      Reconstructed Shot-by-Shot Production Beats ({activeBlueprint.shots.length})
                    </h4>
                    <div className="max-h-72 overflow-y-auto rounded-lg border border-[#E5E2DA]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-[#FAF9F5] text-[10px] uppercase text-[#5E5C55]">
                          <tr>
                            <th className="px-3 py-2">Beat</th>
                            <th className="px-3 py-2">Timing</th>
                            <th className="px-3 py-2">Lens &amp; Move</th>
                            <th className="px-3 py-2">Reconstructed Prompts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0EDE6]">
                          {activeBlueprint.shots.map((sh) => (
                            <tr key={sh.shotNumber}>
                              <td className="px-3 py-2 font-mono font-semibold">#{sh.shotNumber}</td>
                              <td className="px-3 py-2 font-mono text-[11px] text-[#5E5C55]">
                                {sh.startSec}s–{sh.endSec}s ({sh.durationSec}s)
                              </td>
                              <td className="px-3 py-2">
                                <span className="rounded bg-[#FDF6F4] px-1.5 py-0.5 text-[10px] font-semibold text-[#C84B31]">
                                  {sh.lensMm}mm · {sh.cameraMoveName}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-[11px] text-[#161614]">
                                <div>{sh.videoPrompt}</div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 3: PLATFORM WORKFLOW RECIPES ==================== */}
      {subTab === "recipes" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {recipes.map((r) => (
            <div
              key={r.id}
              className="flex flex-col justify-between rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-[#E5C9C2] bg-[#FDF6F4] px-2.5 py-0.5 text-[10px] font-semibold text-[#C84B31]">
                    {r.sourcePlatform}
                  </span>
                  <span className="font-mono text-[10px] text-[#8A877E]">
                    {r.defaultFocalMm} · {r.captionStyle}
                  </span>
                </div>
                <h3 className="font-editorial text-lg text-[#161614]">{r.name}</h3>
                <p className="text-xs leading-relaxed text-[#5E5C55]">{r.description}</p>
                <div className="rounded-lg border border-[#F0EDE6] bg-[#FAF9F5] p-2.5 font-mono text-[10px] text-[#161614] space-y-1">
                  <div>Image: {r.imageModelId}</div>
                  <div>Video: {r.videoModelId}</div>
                  <div>Audio: {r.musicModelId} + {r.voiceModelId}</div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F0EDE6] pt-3">
                <button
                  type="button"
                  onClick={() => loadRecipeIntoDirector(r)}
                  className="flex-1 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31]"
                >
                  Load in Director
                </button>
                <button
                  type="button"
                  onClick={() => saveRecipeAsActivePreset(r)}
                  className="rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                >
                  Set Active Preset
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ==================== SUB-TAB 5: CHANNEL & VIDEO TYPES ==================== */}
      {subTab === "channel_types" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C84B31]">
                <Tv className="h-3.5 w-3.5" />
                Channel Archetypes You Can Launch &amp; Produce Here ({channelArchetypes.length})
              </h3>
              <p className="mt-1 text-xs text-[#5E5C55]">
                Every archetype configures the Visual Style Bible, aspect ratio, optimal generation engine stack, and posting cadence—from <strong className="text-[#161614]">RAVNIR-style epic Viking music videos</strong> to ambient world loops, lore documentaries, and 9:16 hook shorts.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {channelArchetypes.map((arch, idx) => (
                <div
                  key={arch.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-[#FAF9F5] ${
                    idx === 0 ? "border-[#C84B31]/60 bg-[#FDF6F4]/60" : "border-[#E5E2DA]"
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
                    <div className="space-y-2 p-4 pb-2">
                      <h4 className="font-editorial text-base text-[#161614]">{arch.name}</h4>
                      <div className="text-[10px] font-semibold text-[#C84B31]">Ref: {arch.referenceChannel}</div>
                      <p className="text-[11px] leading-relaxed text-[#5E5C55]">{arch.description}</p>
                      <div className="rounded border border-[#E5E2DA] bg-white p-2 font-mono text-[10px] text-[#161614] space-y-0.5">
                        <div>Img: {arch.modelStack.image}</div>
                        <div>Vid: {arch.modelStack.video}</div>
                        <div>Audio: {arch.modelStack.music}</div>
                      </div>
                      <div className="text-[10px] text-[#5E5C55]">
                        <strong>Cadence:</strong> {arch.cadence}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 border-t border-[#E5E2DA] p-4 pt-3">
                    <button
                      type="button"
                      disabled={launchingArchId === arch.id}
                      onClick={() => handleLaunchArchetype(arch)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50"
                    >
                      {launchingArchId === arch.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      Launch New Channel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const r = recipes.find((x) => x.id === arch.defaultRecipeId);
                        if (r) loadRecipeIntoDirector(r);
                      }}
                      className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#161614]"
                    >
                      Load Workflow in Director
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              Video Production Formats &amp; Pacing Matrix ({videoFormats.length} Formats)
            </h3>
            <div className="overflow-x-auto rounded-lg border border-[#E5E2DA]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F5] text-[10px] uppercase text-[#5E5C55]">
                  <tr>
                    <th className="px-3 py-2">Format</th>
                    <th className="px-3 py-2">Ratio &amp; Runtime</th>
                    <th className="px-3 py-2">Cut Pace (ASL)</th>
                    <th className="px-3 py-2">Audio Architecture</th>
                    <th className="px-3 py-2">Recommended Stack</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {videoFormats.map((vf) => (
                    <tr key={vf.id}>
                      <td className="px-3 py-2.5 font-semibold text-[#161614]">{vf.name}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#5E5C55]">
                        {vf.aspectRatio} · {vf.typicalDuration}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#C84B31]">{vf.avgShotLengthSec}</td>
                      <td className="px-3 py-2.5 text-[11px] text-[#5E5C55]">{vf.audioArchitecture}</td>
                      <td className="px-3 py-2.5 font-mono text-[10px] text-[#161614]">
                        {vf.recommendedModels.join(" · ")}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const r = recipes.find((x) => x.id === vf.defaultRecipeId);
                            if (r) loadRecipeIntoDirector(r);
                          }}
                          className="rounded border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#C84B31]"
                        >
                          Apply Format
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 2B: MUSIC VIDEO STUDIO (RAVNIR BEAT-SYNC) ==================== */}
      {subTab === "music_video" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left 4 cols: Track & Style Inputs */}
          <div className="space-y-4 xl:col-span-4">
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#C84B31]">
                <Music className="h-3.5 w-3.5" />
                RAVNIR Beat-Synced Music Video Studio
              </h3>
              <p className="text-[11px] leading-relaxed text-[#5E5C55]">
                Analyze any audio track&apos;s real PCM energy envelope &amp; BPM to auto-slice verses, builds, and heavy drops—snapping Higgsfield / Kling / LTX camera cuts right onto musical bars.
              </p>

              <div>
                <label htmlFor="mv-style-select" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                  Music Video Channel Style
                </label>
                <select
                  id="mv-style-select"
                  aria-label="Music Video Channel Style"
                  value={mvStyleId}
                  onChange={(e) => setMvStyleId(e.target.value)}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                >
                  {musicStyles.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.defaultBpm} BPM)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-1.5">
                {(
                  [
                    ["project", "Project Track"],
                    ["upload", "Upload Song"],
                    ["bpm", "BPM Blueprint"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMvSourceKind(k)}
                    className={`flex-1 rounded-md border py-1.5 text-[11px] font-semibold ${
                      mvSourceKind === k
                        ? "border-[#161614] bg-[#161614] text-white"
                        : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {mvSourceKind === "project" && (
                <div>
                  <label htmlFor="mv-audio-select" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    Select Project Audio Track
                  </label>
                  <select
                    id="mv-audio-select"
                    aria-label="Select Project Audio Track"
                    value={mvAudioPath}
                    onChange={(e) => setMvAudioPath(e.target.value)}
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                  >
                    {projectAudioFiles.map((a) => (
                      <option key={a.relPath} value={a.relPath}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mvSourceKind === "upload" && (
                <div>
                  <label htmlFor="mv-file-upload" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    Upload Song (MP3 / WAV / M4A)
                  </label>
                  <label
                    htmlFor="mv-file-upload"
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#C84B31] bg-[#FDF6F4] p-4 text-xs font-medium text-[#161614]"
                  >
                    <Upload className="h-4 w-4 text-[#C84B31]" />
                    {mvFile ? mvFile.name : "Choose Suno / MP3 / WAV track..."}
                  </label>
                  <input
                    id="mv-file-upload"
                    aria-label="Upload Song File"
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => setMvFile(e.target.files?.[0] || null)}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="mv-title-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    Track Title
                  </label>
                  <input
                    id="mv-title-input"
                    aria-label="Music Video Track Title"
                    type="text"
                    value={mvTitle}
                    onChange={(e) => setMvTitle(e.target.value)}
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
                <div>
                  <label htmlFor="mv-bpm-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    BPM (0 = Auto Detect)
                  </label>
                  <input
                    id="mv-bpm-input"
                    aria-label="Tempo BPM"
                    type="number"
                    min={0}
                    max={180}
                    value={mvBpm}
                    onChange={(e) => setMvBpm(Number(e.target.value))}
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                  />
                </div>
              </div>

              {mvSourceKind === "bpm" && (
                <div>
                  <label htmlFor="mv-dur-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                    Song Length (sec)
                  </label>
                  <input
                    id="mv-dur-input"
                    aria-label="Song Length Seconds"
                    type="number"
                    min={15}
                    max={240}
                    value={mvDuration}
                    onChange={(e) => setMvDuration(Number(e.target.value))}
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 font-mono text-xs text-[#161614]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="mv-lyrics-input" className="mb-1 block text-[11px] font-semibold text-[#161614]">
                  Optional Lyrics (Auto-Timed Across Shots)
                </label>
                <textarea
                  id="mv-lyrics-input"
                  aria-label="Music Video Lyrics"
                  rows={3}
                  value={mvLyrics}
                  onChange={(e) => setMvLyrics(e.target.value)}
                  placeholder="Optional line-by-line lyrics for synced captions..."
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                />
              </div>

              <button
                type="button"
                onClick={handleAnalyzeMusicVideo}
                disabled={Boolean(busyMsg)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#C84B31] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
              >
                {busyMsg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                Analyze Beats &amp; Build Music Video Plan
              </button>
            </div>

            {/* Saved Plans */}
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                Saved Music Video Plans ({mvPlans.length})
              </h3>
              {mvPlans.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#8A877E]">
                  Run beat analysis above to build your first RAVNIR-style beat-locked storyboard.
                </p>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {mvPlans.map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                        activeMvPlan?.id === p.id ? "border-[#161614] bg-[#FAF9F5]" : "border-[#E5E2DA] bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveMvPlanId(p.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-semibold text-[#161614]">{p.title}</div>
                        <div className="text-[10px] text-[#5E5C55]">
                          {p.bpm} BPM · {p.shots.length} cuts · {p.durationSec}s
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete music video plan ${p.title}`}
                        onClick={async () => {
                          const r = await fetch("/api/music-video", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "delete", projectId, planId: p.id }),
                          });
                          const d = await r.json();
                          if (d.plans) setMvPlans(d.plans);
                        }}
                        className="rounded p-1 text-[#8A877E] hover:text-[#C84B31]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 8 cols: Waveform Energy Map & Beat-Locked Shot List */}
          <div className="space-y-4 xl:col-span-8">
            {!activeMvPlan ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E2DA] bg-white py-20 text-center">
                <Music className="mb-2 h-7 w-7 text-[#C84B31]" />
                <div className="text-sm font-semibold text-[#161614]">
                  Build Your First Beat-Synced Music Video
                </div>
                <p className="mt-1 max-w-md text-xs text-[#5E5C55]">
                  Select a track or RAVNIR preset on the left and click Analyze Beats to generate BPM-locked camera moves, Suno/Lyria prompts, and a timed Video Editor timeline.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
                      {activeMvPlan.styleName}
                    </div>
                    <h3 className="font-editorial text-xl text-[#161614]">
                      {activeMvPlan.title}
                    </h3>
                    <p className="text-xs text-[#5E5C55]">
                      {activeMvPlan.bpm} BPM ({activeMvPlan.barSec}s bar) · {activeMvPlan.durationSec}s · {activeMvPlan.shots.length} Beat-Synced Cuts · {activeMvPlan.optics.aspectRatio}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => generateSongInDirector(activeMvPlan)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26]"
                    >
                      <Music className="h-3.5 w-3.5" />
                      Generate Song in Suno / Lyria
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuildMusicTimeline(activeMvPlan)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B]"
                    >
                      Build Beat Timeline
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportMusicCpp(activeMvPlan)}
                      className="rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                    >
                      Export C++ 3D Film
                    </button>
                  </div>
                </div>

                {activeMvPlan.audioRelPath && (
                  <audio
                    controls
                    preload="metadata"
                    src={`/api/media/${activeMvPlan.audioRelPath}`}
                    className="h-9 w-full"
                  />
                )}

                {/* Energy Curve Visualization */}
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#161614]">
                    <span>Audio Energy Envelope &amp; Musical Drops</span>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {activeMvPlan.sections.map((sec) => (
                        <span
                          key={`${sec.name}-${sec.startSec}`}
                          className={`rounded px-1.5 py-0.5 font-mono ${
                            sec.energy === "drop" || sec.energy === "climax"
                              ? "bg-[#FDF2F0] text-[#C84B31]"
                              : sec.energy === "build"
                                ? "bg-amber-50 text-amber-800"
                                : "bg-white text-[#5E5C55]"
                          }`}
                        >
                          {sec.name} ({sec.startSec}s)
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex h-16 items-end gap-0.5">
                    {activeMvPlan.energyCurve.map((val, idx) => (
                      <div
                        key={idx}
                        className="flex-1 rounded-t"
                        style={{
                          height: `${Math.max(12, Math.round(val * 100))}%`,
                          backgroundColor: val >= 0.72 ? "#C84B31" : val >= 0.48 ? "#D89A3C" : "#6D7A86",
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Beat-Synced Shot Table */}
                <div className="max-h-80 overflow-y-auto rounded-lg border border-[#E5E2DA]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#FAF9F5] text-[10px] uppercase text-[#5E5C55]">
                      <tr>
                        <th className="px-3 py-2">Beat</th>
                        <th className="px-3 py-2">Section</th>
                        <th className="px-3 py-2">Window</th>
                        <th className="px-3 py-2">Camera Rig</th>
                        <th className="px-3 py-2">Visual Direction</th>
                        <th className="px-3 py-2 text-right">Director</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                      {activeMvPlan.shots.map((sh) => (
                        <tr key={sh.shotNumber}>
                          <td className="px-3 py-2 font-mono font-semibold">#{sh.shotNumber}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                sh.energy === "drop" || sh.energy === "climax"
                                  ? "bg-[#FDF2F0] text-[#C84B31]"
                                  : "bg-[#FAF9F5] text-[#5E5C55]"
                              }`}
                            >
                              {sh.sectionName}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px] text-[#5E5C55]">
                            {sh.startSec}s–{sh.endSec}s
                          </td>
                          <td className="px-3 py-2 text-[10px] font-semibold text-[#161614]">
                            {sh.lensMm}mm · {sh.cameraMoveName}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-[#5E5C55]">
                            <div className="line-clamp-2">{sh.videoPrompt}</div>
                            {sh.lyricCue && (
                              <div className="mt-0.5 font-mono text-[10px] text-[#C84B31]">
                                ♪ {sh.lyricCue}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => loadMusicShotInDirector(sh, activeMvPlan)}
                              className="rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-semibold text-[#161614] hover:border-[#C84B31]"
                            >
                              Direct Shot
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Modal (Esc & Close button) */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-xs"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={lightboxMedia.title}
            className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-3">
              <span className="text-xs font-semibold text-[#161614]">{lightboxMedia.title}</span>
              <button
                type="button"
                aria-label="Close lightbox preview"
                onClick={() => setLightboxMedia(null)}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-black p-2">
              {lightboxMedia.kind === "image" && (
                <img
                  src={lightboxMedia.src}
                  alt={lightboxMedia.title}
                  className="mx-auto max-h-[78vh] w-auto object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
