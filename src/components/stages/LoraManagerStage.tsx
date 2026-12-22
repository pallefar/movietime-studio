"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Filter,
  Flame,
  FolderOpen,
  Globe,
  HardDrive,
  Info,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import type {
  ActiveLoraEntry,
  CuratedLoraPack,
  DownloadProgressRecord,
  InstalledModelRecord,
  ModelAssetCategory,
  ModelHubSource,
  NsfwFilterMode,
  OnlineModelRepo,
  RemoteModelItem,
  RemoteModelVersion,
} from "@/lib/lora-registry";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  onOpenSettings: () => void;
  onNavigateStage: (stage: StudioStage) => void;
}

type ManagerSubTab = "browse" | "library" | "repos" | "packs";

interface HfFileOption {
  path: string;
  fileName: string;
  sizeMb: number;
  downloadUrl: string;
}

const QUICK_SFW_CHIPS = [
  { label: "Cinematic", query: "cinematic" },
  { label: "Dark Fantasy", query: "dark fantasy" },
  { label: "Viking / RAVNIR", query: "viking" },
  { label: "Photorealistic", query: "photorealistic" },
  { label: "Anime Style", query: "anime" },
  { label: "Character Detail", query: "detail" },
  { label: "Lighting", query: "lighting" },
  { label: "Video Motion", query: "motion" },
];

const QUICK_NSFW_CHIPS = [
  { label: "Artistic Nude / Boudoir", query: "nude boudoir", base: "Flux.1 D" },
  { label: "Uncensored Realism", query: "nsfw realistic", base: "Flux.1 D" },
  { label: "Pony / Illustrious 18+", query: "nsfw", base: "Pony" },
  { label: "NSFW Video (Wan / LTX)", query: "nsfw", base: "Wan Video" },
];

const BASE_MODEL_OPTIONS = [
  { value: "ALL", label: "All Architectures" },
  { value: "Flux.1 D", label: "Flux.1 D" },
  { value: "Flux.2", label: "Flux.2" },
  { value: "ZImageTurbo", label: "Z-Image-Turbo (Mac MLX)" },
  { value: "Wan Video", label: "Wan 2.1 / 2.2 Video" },
  { value: "LTXV", label: "LTX-Video / LTX-2.3" },
  { value: "SDXL 1.0", label: "SDXL 1.0" },
  { value: "Pony", label: "Pony Diffusion V6" },
  { value: "Illustrious", label: "Illustrious XL" },
  { value: "SD 1.5", label: "SD 1.5" },
  { value: "Qwen", label: "Qwen Image" },
  { value: "MiniMax H3", label: "MiniMax H3" },
];

const TYPE_OPTIONS = [
  { value: "LORA", label: "LoRA" },
  { value: "Checkpoint", label: "Checkpoint / Base Model" },
  { value: "Controlnet", label: "ControlNet" },
  { value: "TextualInversion", label: "Embedding / TI" },
  { value: "Upscaler", label: "Upscaler (4x/ESRGAN)" },
  { value: "VAE", label: "VAE / TAESD" },
  { value: "MotionModule", label: "Motion Module" },
  { value: "ALL", label: "All Types" },
];

const AGE_STORAGE_KEY = "movietime_age_verified_18";

export function LoraManagerStage({ bundle, onOpenSettings, onNavigateStage }: Props) {
  const projectId = bundle.project.id;

  const [subTab, setSubTab] = useState<ManagerSubTab>("browse");
  const [loadingInit, setLoadingInit] = useState(true);
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Server data
  const [repositories, setRepositories] = useState<OnlineModelRepo[]>([]);
  const [curatedPacks, setCuratedPacks] = useState<CuratedLoraPack[]>([]);
  const [installed, setInstalled] = useState<InstalledModelRecord[]>([]);
  const [activeStack, setActiveStack] = useState<ActiveLoraEntry[]>([]);
  const [downloads, setDownloads] = useState<DownloadProgressRecord[]>([]);
  const [keyStatus, setKeyStatus] = useState<{ civitaiConfigured: boolean; hfConfigured: boolean }>({
    civitaiConfigured: false,
    hfConfigured: false,
  });
  const [storagePaths, setStoragePaths] = useState<{ libraryRoot: string; comfyModelsRoot: string }>({
    libraryRoot: "",
    comfyModelsRoot: "",
  });

  // Search & NSFW State
  const [source, setSource] = useState<ModelHubSource>("civitai");
  const [query, setQuery] = useState("");
  const [modelType, setModelType] = useState("LORA");
  const [baseModel, setBaseModel] = useState("ALL");
  const [sort, setSort] = useState("Most Downloaded");
  const [nsfwFilter, setNsfwFilter] = useState<NsfwFilterMode>("sfw");
  const [ageVerified18Plus, setAgeVerified18Plus] = useState(false);
  const [blurNsfw, setBlurNsfw] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Gate & Inspect Modals
  const [pendingNsfwMode, setPendingNsfwMode] = useState<NsfwFilterMode | null>(null);
  const [ageModalOpen, setAgeModalOpen] = useState(false);
  const [ageConfirmChecked, setAgeConfirmChecked] = useState(false);
  const [inspectItem, setInspectItem] = useState<RemoteModelItem | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<RemoteModelVersion | null>(null);
  const [hfModalRepo, setHfModalRepo] = useState<RemoteModelItem | null>(null);
  const [hfFiles, setHfFiles] = useState<HfFileOption[]>([]);
  const [loadingHfFiles, setLoadingHfFiles] = useState(false);

  // Remote Results
  const [remoteItems, setRemoteItems] = useState<RemoteModelItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  // Custom Add & Library Filter
  const [libFilter, setLibFilter] = useState<"all" | "sfw" | "nsfw">("all");
  const [customRef, setCustomRef] = useState("");
  const [customName, setCustomName] = useState("");
  const [customBase, setCustomBase] = useState("Flux.1 D");
  const [customTriggers, setCustomTriggers] = useState("");
  const [customWeight, setCustomWeight] = useState(0.85);
  const [customNsfw, setCustomNsfw] = useState(false);

  // DeepSeek AI Prompt Studio (SFW & 18+ Uncensored NSFW)
  const [dsStatus, setDsStatus] = useState<{
    codexAvailable: boolean;
    deepseekConfigured: boolean;
    ollamaAvailable: boolean;
    preferredOllamaModel: string;
  }>({ codexAvailable: false, deepseekConfigured: false, ollamaAvailable: false, preferredOllamaModel: "" });
  const [dsIdea, setDsIdea] = useState(
    "Candlelit stone chamber at dusk, chiaroscuro ember light reflecting off damp dark velvet and weathered iron."
  );
  const [dsArch, setDsArch] = useState("Flux.1 D");
  const [dsBackend, setDsBackend] = useState<"auto" | "codex" | "deepseek" | "deepseek_r1" | "ollama">("auto");
  const [dsMode, setDsMode] = useState<"sfw" | "nsfw">("sfw");
  const [dsGenerating, setDsGenerating] = useState(false);
  const [dsResult, setDsResult] = useState<{
    positivePrompt: string;
    negativePrompt: string;
    cameraNotes: string;
    backendUsed: string;
    modelUsed: string;
  } | null>(null);

  // Restore 18+ age verification session preference cleanly on client
  useEffect(() => {
    try {
      if (localStorage.getItem(AGE_STORAGE_KEY) === "1") {
        setAgeVerified18Plus(true);
      }
    } catch {}
  }, []);

  const refreshLocalState = useCallback(async () => {
    try {
      const [res, peRes] = await Promise.all([
        fetch(`/api/lora-manager?projectId=${encodeURIComponent(projectId)}`),
        fetch("/api/prompt-enhancer"),
      ]);
      const d = await res.json();
      const pe = await peRes.json().catch(() => null);
      if (d.ok) {
        setRepositories(d.repositories || []);
        setCuratedPacks(d.curatedPacks || []);
        setInstalled(d.installed || []);
        setActiveStack(d.activeStack || []);
        setDownloads(d.downloads || []);
        if (d.keyStatus) setKeyStatus(d.keyStatus);
        if (d.storagePaths) setStoragePaths(d.storagePaths);
      }
      if (pe?.ok) {
        setDsStatus({
          codexAvailable: Boolean(pe.codexAvailable),
          deepseekConfigured: Boolean(pe.deepseekConfigured),
          ollamaAvailable: Boolean(pe.ollamaAvailable),
          preferredOllamaModel: String(pe.preferredOllamaModel || ""),
        });
      }
    } catch {
      setErrorMsg("Failed to load LoRA Manager state.");
    } finally {
      setLoadingInit(false);
    }
  }, [projectId]);

  const runSearch = useCallback(
    async (opts?: {
      src?: ModelHubSource;
      q?: string;
      mType?: string;
      bModel?: string;
      s?: string;
      nsfwMode?: NsfwFilterMode;
      verified?: boolean;
      cursor?: string | null;
      append?: boolean;
    }) => {
      const targetSrc = opts?.src ?? source;
      const targetQ = opts?.q ?? query;
      const targetType = opts?.mType ?? modelType;
      const targetBase = opts?.bModel ?? baseModel;
      const targetSort = opts?.s ?? sort;
      const targetNsfw = opts?.nsfwMode ?? nsfwFilter;
      const isVerified = opts?.verified ?? ageVerified18Plus;

      setSearching(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/lora-manager", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "search",
            projectId,
            source: targetSrc,
            query: targetQ,
            modelType: targetType,
            baseModel: targetBase,
            sort: targetSort,
            nsfwFilter: isVerified ? targetNsfw : "sfw",
            ageVerified18Plus: isVerified,
            limit: 24,
            cursor: opts?.cursor || undefined,
          }),
        });
        const d = await res.json();
        if (!res.ok || !d.ok) throw new Error(d.error || "Search failed");
        const fetched = (d.items || []) as RemoteModelItem[];
        setRemoteItems((prev) => (opts?.append ? [...prev, ...fetched] : fetched));
        setNextCursor(d.nextCursor || null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed querying repository.");
      } finally {
        setSearching(false);
      }
    },
    [source, query, modelType, baseModel, sort, nsfwFilter, ageVerified18Plus, projectId]
  );

  useEffect(() => {
    refreshLocalState();
    runSearch({ src: "civitai", q: "", mType: "LORA", bModel: "ALL", nsfwMode: "sfw", verified: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Poll download progress cleanly while any download is running
  const hasActiveDownloads = useMemo(
    () => downloads.some((d) => d.status === "downloading" || d.status === "queued"),
    [downloads]
  );

  useEffect(() => {
    if (!hasActiveDownloads) return;
    const t = setInterval(() => {
      refreshLocalState();
    }, 1200);
    return () => clearInterval(t);
  }, [hasActiveDownloads, refreshLocalState]);

  // Escape handler for open modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (ageModalOpen) {
        setAgeModalOpen(false);
        setPendingNsfwMode(null);
      } else if (inspectItem) {
        setInspectItem(null);
      } else if (hfModalRepo) {
        setHfModalRepo(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ageModalOpen, inspectItem, hfModalRepo]);

  const handleSelectNsfwFilter = (mode: NsfwFilterMode) => {
    if (mode !== "sfw" && !ageVerified18Plus) {
      setPendingNsfwMode(mode);
      setAgeConfirmChecked(false);
      setAgeModalOpen(true);
      return;
    }
    setNsfwFilter(mode);
    runSearch({ nsfwMode: mode, verified: ageVerified18Plus });
  };

  const handleConfirmAgeVerification = () => {
    if (!ageConfirmChecked) return;
    setAgeVerified18Plus(true);
    try {
      localStorage.setItem(AGE_STORAGE_KEY, "1");
    } catch {}
    const nextMode = pendingNsfwMode || "all_nsfw";
    setNsfwFilter(nextMode);
    setAgeModalOpen(false);
    setPendingNsfwMode(null);
    setStatusMsg("18+ Mature/NSFW mode unlocked. Previews remain blurred until clicked.");
    runSearch({ nsfwMode: nextMode, verified: true });
  };

  const handleLock18Plus = () => {
    setAgeVerified18Plus(false);
    setNsfwFilter("sfw");
    setDsMode("sfw");
    setBlurNsfw(true);
    setRevealedIds({});
    try {
      localStorage.removeItem(AGE_STORAGE_KEY);
    } catch {}
    setStatusMsg("Locked 18+ mode — strict SFW Only filter restored.");
    runSearch({ nsfwMode: "sfw", verified: false });
  };

  const handleGenerateDeepSeekPrompt = async () => {
    if (!dsIdea.trim() || dsGenerating) return;
    if (dsMode === "nsfw" && !ageVerified18Plus) {
      setPendingNsfwMode("all_nsfw");
      setAgeConfirmChecked(false);
      setAgeModalOpen(true);
      return;
    }
    setDsGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/prompt-enhancer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: dsIdea,
          mode: dsMode,
          ageVerified18Plus,
          backend: dsBackend,
          targetArchitecture: dsArch,
          activeLoras: activeStack
            .filter((l) => l.enabled)
            .map((l) => ({
              name: l.name,
              weight: l.weight,
              triggerWords: l.triggerWords,
              baseModel: l.baseModel,
              nsfw: l.nsfw,
            })),
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "DeepSeek prompt generation failed");
      setDsResult({
        positivePrompt: d.positivePrompt,
        negativePrompt: d.negativePrompt,
        cameraNotes: d.cameraNotes || "",
        backendUsed: d.backendUsed,
        modelUsed: d.modelUsed,
      });
      setStatusMsg(`Crafted ${dsMode.toUpperCase()} prompt via ${d.backendUsed} (${d.modelUsed}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed generating DeepSeek prompt");
    } finally {
      setDsGenerating(false);
    }
  };

  const sendCraftedPromptToCinemaStudio = () => {
    if (!dsResult?.positivePrompt) return;
    try {
      localStorage.setItem(
        "movietime_pending_director_prompt",
        JSON.stringify({
          positivePrompt: dsResult.positivePrompt,
          negativePrompt: dsResult.negativePrompt,
        })
      );
    } catch {}
    onNavigateStage("cinema_studio");
  };

  const persistStack = async (next: ActiveLoraEntry[], toast?: string) => {
    setActiveStack(next);
    try {
      const res = await fetch("/api/lora-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_stack", projectId, stack: next }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Save failed");
      if (d.activeStack) setActiveStack(d.activeStack);
      if (toast) setStatusMsg(toast);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed saving active LoRA stack");
    }
  };

  const isInActiveStack = (itemIdOrFile: string) =>
    activeStack.some((s) => s.id === itemIdOrFile || s.filename === itemIdOrFile);

  const toggleRemoteInStack = async (item: RemoteModelItem, ver?: RemoteModelVersion | null) => {
    if (isInActiveStack(item.id)) {
      const next = activeStack.filter((s) => s.id !== item.id);
      await persistStack(next, `Removed "${item.name}" from Active LoRA Stack.`);
      return;
    }
    const localMatch = installed.find(
      (i) => i.filename === (ver?.fileName || item.fileName) || i.sourceUrl === item.downloadUrl
    );
    const entry: ActiveLoraEntry = {
      id: item.id,
      name: item.name,
      filename: ver?.fileName || item.fileName,
      category: item.category,
      baseModel: ver?.baseModel || item.baseModel,
      weight: 0.85,
      clipWeight: 0.85,
      triggerWords: (ver?.trainedWords?.length ? ver.trainedWords : item.trainedWords) || [],
      enabled: true,
      injectTriggers: true,
      nsfw: item.nsfw,
      localPath: localMatch?.absPath,
      remoteUrl: ver?.downloadUrl || item.downloadUrl,
      source: item.source,
    };
    await persistStack([entry, ...activeStack], `Added "${item.name}" to Active LoRA Stack.`);
  };

  const toggleInstalledInStack = async (rec: InstalledModelRecord) => {
    if (isInActiveStack(rec.id) || isInActiveStack(rec.filename)) {
      const next = activeStack.filter((s) => s.id !== rec.id && s.filename !== rec.filename);
      await persistStack(next, `Removed "${rec.name}" from Active LoRA Stack.`);
      return;
    }
    const entry: ActiveLoraEntry = {
      id: rec.id,
      name: rec.name,
      filename: rec.filename,
      category: rec.category,
      baseModel: rec.baseModel,
      weight: rec.defaultWeight || 0.85,
      clipWeight: rec.defaultWeight || 0.85,
      triggerWords: rec.triggerWords || [],
      enabled: true,
      injectTriggers: true,
      nsfw: rec.nsfw,
      localPath: rec.absPath,
      remoteUrl: rec.sourceUrl || undefined,
      source: rec.source,
    };
    await persistStack([entry, ...activeStack], `Activated "${rec.name}" in Project Stack.`);
  };

  const startDownloadItem = async (opts: {
    name: string;
    downloadUrl: string;
    fileName: string;
    category: ModelAssetCategory;
    baseModel: string;
    triggerWords?: string[];
    nsfw?: boolean;
    nsfwLevel?: number;
    source: ModelHubSource | "custom";
    sourceUrl?: string;
    previewUrl?: string;
    sha256?: string;
  }) => {
    setErrorMsg(null);
    setStatusMsg(`Starting download: ${opts.fileName}...`);
    try {
      const res = await fetch("/api/lora-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "download",
          projectId,
          ...opts,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Download failed");
      if (d.downloads) setDownloads(d.downloads);
      setStatusMsg(`Downloading ${opts.fileName} into MovieTime LoRA Library (auto-linked to ComfyUI)...`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Download failed");
    }
  };

  const openHfFilePicker = async (item: RemoteModelItem) => {
    const repoId = item.id.replace(/^hf:/, "");
    setHfModalRepo(item);
    setHfFiles([]);
    setLoadingHfFiles(true);
    try {
      const res = await fetch("/api/lora-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect_hf_files", repoId }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Failed inspecting repo files");
      setHfFiles(d.files || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed inspecting Hugging Face repo");
      setHfModalRepo(null);
    } finally {
      setLoadingHfFiles(false);
    }
  };

  const handleAddCustomRemote = async () => {
    if (!customRef.trim()) return;
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lora-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_custom_remote",
          projectId,
          remoteRef: customRef.trim(),
          name: customName.trim() || undefined,
          baseModel: customBase,
          triggerWords: customTriggers
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          defaultWeight: customWeight,
          nsfw: ageVerified18Plus && customNsfw,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Failed adding custom LoRA");
      setActiveStack(d.activeStack || []);
      setCustomRef("");
      setCustomName("");
      setCustomTriggers("");
      setStatusMsg("Added custom LoRA / HuggingFace repo to Active Stack.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed adding custom LoRA");
    }
  };

  const handleDeleteInstalled = async (id: string, name: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lora-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_installed", id }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Delete failed");
      setInstalled(d.installed || []);
      setStatusMsg(`Deleted local file "${name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed deleting file");
    }
  };

  const filteredInstalled = useMemo(() => {
    return installed.filter((it) => {
      if (!ageVerified18Plus && it.nsfw) return false;
      if (libFilter === "sfw") return !it.nsfw;
      if (libFilter === "nsfw") return it.nsfw;
      return true;
    });
  }, [installed, libFilter, ageVerified18Plus]);

  if (loadingInit) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-[#8A877E] gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
        Loading General-Purpose LoRA &amp; Model Manager...
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[#161614]">
      {/* Header & NSFW Control Bar */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <Layers className="h-3.5 w-3.5" />
              <span>General-Purpose LoRA &amp; Model Manager · Civitai + Multi-Hub</span>
              <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-0.5 text-[10px] font-semibold normal-case text-[#161614]">
                {installed.length} Installed · {activeStack.filter((s) => s.enabled).length} Active in Stack
              </span>
            </div>
            <h2 className="font-editorial text-2xl font-normal text-[#161614]">
              Civitai Model Library, Hugging Face, ComfyUI-Manager &amp; 18+ NSFW Controls
            </h2>
            <p className="max-w-3xl text-xs text-[#5E5C55]">
              Browse, filter, and download LoRAs, checkpoints, ControlNets, and 4K upscalers directly from{" "}
              <strong>Civitai</strong>, <strong>Hugging Face</strong>, <strong>ComfyUI-Manager</strong>, and{" "}
              <strong>OpenModelDB</strong>. Stack multiple LoRAs with live weights and trigger words into{" "}
              <strong>Cinema Studio</strong>, <strong>ComfyUI Pro</strong>, and <strong>Apple Silicon MLX</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#C84B31]" />
              {keyStatus.civitaiConfigured ? "Civitai Key Active" : "Add Civitai / HF Key"}
            </button>
            <button
              type="button"
              onClick={() => onNavigateStage("cinema_studio")}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2E2E2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C84B31]" />
              Open Cinema Studio
            </button>
          </div>
        </div>

        {/* Dedicated NSFW Content Rating Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#161614]">
              {ageVerified18Plus ? (
                <Unlock className="h-3.5 w-3.5 text-[#C84B31]" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              )}
              Content Rating Filter:
            </span>
            {(
              [
                ["sfw", "SFW Only (PG / PG-13)"],
                ["mature", "Mature R (18+)"],
                ["all_nsfw", "Include NSFW · X/XXX (18+)"],
                ["nsfw_only", "NSFW Only (18+)"],
              ] as Array<[NsfwFilterMode, string]>
            ).map(([mode, lbl]) => {
              const active = nsfwFilter === mode;
              const isAdultMode = mode !== "sfw";
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleSelectNsfwFilter(mode)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31] ${
                    active
                      ? isAdultMode
                        ? "border-[#9E2A1C] bg-[#9E2A1C] text-white"
                        : "border-emerald-700 bg-emerald-700 text-white"
                      : "border-[#DDD9CE] bg-white text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                  }`}
                >
                  {isAdultMode && !ageVerified18Plus && <Lock className="h-3 w-3" />}
                  {lbl}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {ageVerified18Plus && (
              <>
                <button
                  type="button"
                  onClick={() => setBlurNsfw((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                >
                  {blurNsfw ? <EyeOff className="h-3.5 w-3.5 text-[#C84B31]" /> : <Eye className="h-3.5 w-3.5 text-emerald-700" />}
                  Blur NSFW Previews: {blurNsfw ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={handleLock18Plus}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5E5C55] hover:border-[#9E2A1C] hover:text-[#9E2A1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                >
                  <Lock className="h-3 w-3" /> Lock 18+
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sub-Tab Bar */}
        <div className="flex flex-wrap gap-2 border-t border-[#F0EDE6] pt-3">
          {(
            [
              ["browse", "Browse Civitai & Hubs", Search],
              ["library", `Installed Library & Stack (${installed.length} / ${activeStack.length})`, HardDrive],
              ["repos", `Online Repos (${repositories.length || 10})`, Globe],
              ["packs", `Curated Packs (${curatedPacks.length})`, Flame],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31] ${
                subTab === id
                  ? "border-[#161614] bg-[#161614] text-white"
                  : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Status & Error Banners */}
      {statusMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} aria-label="Dismiss notification">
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

      {/* Active Downloads Strip */}
      {downloads.length > 0 && (
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
            <span className="flex items-center gap-1.5">
              <Download className="h-3.5 w-3.5 text-[#C84B31]" />
              Model Downloads ({downloads.filter((d) => d.status === "downloading").length} active)
            </span>
            <button
              type="button"
              onClick={refreshLocalState}
              className="inline-flex items-center gap-1 text-[11px] text-[#161614] hover:text-[#C84B31]"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {downloads.slice(0, 6).map((dl) => (
              <div key={dl.id} className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-[#161614]">{dl.filename}</span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      dl.status === "completed"
                        ? "bg-emerald-100 text-emerald-800"
                        : dl.status === "failed"
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {dl.status === "downloading" ? `${dl.pct}%` : dl.status.toUpperCase()}
                  </span>
                </div>
                {dl.status === "downloading" && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E2DA]">
                    <div
                      className="h-full bg-[#C84B31] transition-all"
                      style={{ width: `${Math.max(5, dl.pct)}%` }}
                    />
                  </div>
                )}
                {dl.error && <p className="text-[11px] text-[#9E2A1C]">{dl.error}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 1: BROWSE CIVITAI & ONLINE HUBS ==================== */}
      {subTab === "browse" && (
        <div className="space-y-4">
          {/* Search Controls Card */}
          <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
            {/* Live Hub Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                Source Hub:
              </span>
              {(
                [
                  ["civitai", "Civitai (Primary · NSFW & All Base Models)"],
                  ["huggingface", "Hugging Face Hub"],
                  ["comfyui_manager", "ComfyUI-Manager (567+)"],
                  ["openmodeldb", "OpenModelDB Upscalers (672+)"],
                ] as Array<[ModelHubSource, string]>
              ).map(([srcId, lbl]) => (
                <button
                  key={srcId}
                  type="button"
                  onClick={() => {
                    setSource(srcId);
                    runSearch({ src: srcId, cursor: null });
                  }}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31] ${
                    source === srcId
                      ? "border-[#C84B31] bg-[#FDF6F4] text-[#C84B31]"
                      : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55] hover:border-[#161614]"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Filter Inputs */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch({ cursor: null });
              }}
              className="grid gap-3 md:grid-cols-12 items-end"
            >
              <div className="md:col-span-5">
                <label htmlFor="lora-search-query" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
                  Search Keywords, Trigger Tags, or Style
                </label>
                <input
                  id="lora-search-query"
                  aria-label="Search Keywords, Trigger Tags, or Style"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g. viking armor, dark fantasy, detail, film grain..."
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="lora-type-select" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
                  Model Type
                </label>
                <select
                  id="lora-type-select"
                  aria-label="Model Type"
                  value={modelType}
                  onChange={(e) => {
                    setModelType(e.target.value);
                    runSearch({ mType: e.target.value, cursor: null });
                  }}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                >
                  {TYPE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="lora-base-select" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
                  Base Architecture
                </label>
                <select
                  id="lora-base-select"
                  aria-label="Base Architecture"
                  value={baseModel}
                  onChange={(e) => {
                    setBaseModel(e.target.value);
                    runSearch({ bModel: e.target.value, cursor: null });
                  }}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                >
                  {BASE_MODEL_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="lora-sort-select" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
                  Sort Order
                </label>
                <select
                  id="lora-sort-select"
                  aria-label="Sort Order"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    runSearch({ s: e.target.value, cursor: null });
                  }}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                >
                  <option value="Most Downloaded">Most Downloaded</option>
                  <option value="Highest Rated">Highest Rated</option>
                  <option value="Newest">Newest</option>
                </select>
              </div>

              <div className="md:col-span-1">
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#161614]"
                >
                  {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  Go
                </button>
              </div>
            </form>

            {/* Quick Category Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                <Filter className="h-3 w-3" /> Quick Filters:
              </span>
              {QUICK_SFW_CHIPS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    setQuery(c.query);
                    runSearch({ q: c.query, cursor: null });
                  }}
                  className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-medium text-[#161614] hover:border-[#C84B31] hover:bg-[#FDF6F4]"
                >
                  {c.label}
                </button>
              ))}
              {ageVerified18Plus &&
                QUICK_NSFW_CHIPS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => {
                      const nextMode: NsfwFilterMode = nsfwFilter === "sfw" ? "all_nsfw" : nsfwFilter;
                      setQuery(c.query);
                      setBaseModel(c.base);
                      setNsfwFilter(nextMode);
                      runSearch({
                        q: c.query,
                        bModel: c.base,
                        nsfwMode: nextMode,
                        verified: true,
                        cursor: null,
                      });
                    }}
                    className="rounded-full border border-[#9E2A1C]/40 bg-[#FDF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E2A1C] hover:border-[#9E2A1C]"
                  >
                    18+ {c.label}
                  </button>
                ))}
            </div>
          </div>

          {/* Remote Search Results Grid */}
          {searching && remoteItems.length === 0 ? (
            <div className="flex items-center justify-center rounded-xl border border-[#E5E2DA] bg-white py-16 text-xs text-[#5E5C55] gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
              Querying live {source.replace("_", "-")} repository...
            </div>
          ) : remoteItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E5E2DA] bg-white p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#161614]">No matching models found for the current filters.</p>
              <p className="text-xs text-[#5E5C55]">
                Try clearing the base architecture filter or switching between Most Downloaded and Highest Rated.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {remoteItems.map((item) => {
                const stacked = isInActiveStack(item.id) || isInActiveStack(item.fileName);
                const isBlurred = blurNsfw && (item.nsfw || item.previewNsfwLevel >= 4) && !revealedIds[item.id];
                return (
                  <article
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xs transition hover:border-[#8A877E]"
                  >
                    {/* Preview Media */}
                    <div className="relative h-44 w-full overflow-hidden border-b border-[#E5E2DA] bg-[#FAF9F6]">
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          className={`h-full w-full object-cover transition duration-300 ${
                            isBlurred ? "scale-105 blur-xl" : ""
                          }`}
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center">
                          <Layers className="h-7 w-7 text-[#C84B31]/60" />
                          <span className="text-[11px] font-semibold text-[#161614]">{item.source.toUpperCase()}</span>
                          <span className="line-clamp-1 font-mono text-[10px] text-[#5E5C55]">{item.fileName}</span>
                        </div>
                      )}

                      {isBlurred && (
                        <button
                          type="button"
                          onClick={() => setRevealedIds((p) => ({ ...p, [item.id]: true }))}
                          className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-white backdrop-blur-xs hover:bg-black/35"
                        >
                          <EyeOff className="h-5 w-5" />
                          <span className="text-xs font-semibold">18+ Preview Blurred ({item.ratingLabel})</span>
                          <span className="text-[10px] text-white/80">Click to reveal</span>
                        </button>
                      )}

                      {/* Top Badges */}
                      <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                        <span className="rounded bg-[#161614]/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {item.baseModel}
                        </span>
                        <span className="rounded bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-[#161614]">
                          {item.modelType}
                        </span>
                      </div>
                      <div className="absolute right-2.5 top-2.5">
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            item.ratingLabel === "PG" || item.ratingLabel === "PG-13"
                              ? "bg-emerald-600/90 text-white"
                              : "bg-[#9E2A1C]/90 text-white"
                          }`}
                        >
                          {item.ratingLabel}
                        </span>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="line-clamp-1 text-sm font-semibold text-[#161614]">{item.name}</h3>
                          <span className="shrink-0 font-mono text-[10px] text-[#5E5C55]">
                            {item.fileSizeMb ? `${item.fileSizeMb} MB` : item.source}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5E5C55]">
                          by <strong>{item.creator}</strong>
                          {item.downloads > 0 && ` · ${item.downloads.toLocaleString()} DLs`}
                          {item.securityStatus === "Verified Clean" && (
                            <span className="ml-1.5 text-emerald-700 font-medium">✓ Clean Scan</span>
                          )}
                        </p>
                        {item.description && (
                          <p className="line-clamp-2 text-[11px] leading-relaxed text-[#5E5C55]">
                            {item.description}
                          </p>
                        )}
                        {item.trainedWords.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-1">
                            <Tag className="h-3 w-3 text-[#C84B31]" />
                            {item.trainedWords.slice(0, 3).map((tw) => (
                              <button
                                key={tw}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(tw);
                                  setStatusMsg(`Copied trigger word "${tw}"`);
                                }}
                                title="Click to copy trigger word"
                                className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[10px] text-[#161614] hover:border-[#C84B31]"
                              >
                                {tw}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F0EDE6] pt-2.5">
                        {item.source === "huggingface" ? (
                          <button
                            type="button"
                            onClick={() => openHfFilePicker(item)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-[#161614] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#C84B31]"
                          >
                            <FolderOpen className="h-3.5 w-3.5" /> Inspect Files
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              startDownloadItem({
                                name: item.name,
                                downloadUrl: item.downloadUrl,
                                fileName: item.fileName,
                                category: item.category,
                                baseModel: item.baseModel,
                                triggerWords: item.trainedWords,
                                nsfw: item.nsfw,
                                nsfwLevel: item.nsfwLevel,
                                source: item.source,
                                sourceUrl: item.pageUrl,
                                previewUrl: item.previewUrl,
                                sha256: item.sha256,
                              })
                            }
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-[#161614] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#C84B31]"
                          >
                            <Download className="h-3.5 w-3.5" /> Download
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleRemoteInStack(item)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                            stacked
                              ? "border-[#C84B31] bg-[#FDF6F4] text-[#C84B31]"
                              : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#161614]"
                          }`}
                        >
                          {stacked ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          {stacked ? "In Stack" : "+ Stack"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectItem(item);
                            setSelectedVersion(item.versions?.[0] || null);
                          }}
                          aria-label={`Inspect ${item.name}`}
                          className="rounded-md border border-[#E5E2DA] bg-white p-1.5 text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {nextCursor && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={searching}
                onClick={() => runSearch({ cursor: nextCursor, append: true })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-4 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-50"
              >
                {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Load More Results
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: INSTALLED LIBRARY & ACTIVE STACK ==================== */}
      {subTab === "library" && (
        <div className="space-y-5">
          {/* Active Project Stack */}
          <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[#161614]">
                  <Sliders className="h-4 w-4 text-[#C84B31]" />
                  Active Project LoRA Stack ({activeStack.length})
                </h3>
                <p className="text-xs text-[#5E5C55]">
                  Enabled LoRAs automatically inject trigger words &amp; adapter nodes into Cinema Studio, ComfyUI Pro, and Apple Silicon MLX.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateStage("cinema_studio")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26]"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Use in Cinema Studio
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateStage("comfyui")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                >
                  <FileCode2 className="h-3.5 w-3.5" /> Use in ComfyUI Pro
                </button>
              </div>
            </div>

            {activeStack.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E5E2DA] bg-[#FAF9F6] p-6 text-center text-xs text-[#5E5C55]">
                No LoRAs in this project&apos;s stack yet. Click <strong>+ Stack</strong> on any Civitai/Hugging Face model or local file below.
              </div>
            ) : (
              <div className="space-y-3">
                {activeStack.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          aria-label={`Enable ${item.name}`}
                          onClick={() =>
                            persistStack(
                              activeStack.map((x) => (x.id === item.id ? { ...x, enabled: !x.enabled } : x))
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            item.enabled ? "bg-emerald-600 text-white" : "bg-[#DDD9CE] text-[#5E5C55]"
                          }`}
                        >
                          {item.enabled ? "ON" : "OFF"}
                        </button>
                        <span className="text-xs font-semibold text-[#161614]">{item.name}</span>
                        <span className="rounded border border-[#E5E2DA] bg-white px-2 py-0.5 font-mono text-[10px] text-[#5E5C55]">
                          {item.baseModel}
                        </span>
                        {item.nsfw && (
                          <span className="rounded bg-[#9E2A1C] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            18+
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const tag = `<lora:${item.filename.replace(/\.\w+$/, "")}:${item.weight}>`;
                            navigator.clipboard?.writeText(tag);
                            setStatusMsg(`Copied ${tag}`);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 font-mono text-[10px] text-[#161614] hover:border-[#161614]"
                        >
                          <Copy className="h-3 w-3" /> &lt;lora:{item.weight}&gt;
                        </button>
                        <button
                          type="button"
                          onClick={() => persistStack(activeStack.filter((x) => x.id !== item.id))}
                          aria-label={`Remove ${item.name} from stack`}
                          className="rounded p-1 text-[#8A877E] hover:text-[#9E2A1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-3 items-center">
                      <div>
                        <label htmlFor={`w-${item.id}`} className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                          Model Weight: <strong className="text-[#161614]">{item.weight}</strong>
                        </label>
                        <input
                          id={`w-${item.id}`}
                          aria-label={`Model Weight for ${item.name}`}
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={item.weight}
                          onChange={(e) =>
                            persistStack(
                              activeStack.map((x) =>
                                x.id === item.id ? { ...x, weight: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="w-full accent-[#C84B31]"
                        />
                      </div>
                      <div>
                        <label htmlFor={`cw-${item.id}`} className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                          CLIP Weight: <strong className="text-[#161614]">{item.clipWeight}</strong>
                        </label>
                        <input
                          id={`cw-${item.id}`}
                          aria-label={`CLIP Weight for ${item.name}`}
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={item.clipWeight}
                          onChange={(e) =>
                            persistStack(
                              activeStack.map((x) =>
                                x.id === item.id ? { ...x, clipWeight: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="w-full accent-[#161614]"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#5E5C55] truncate">
                          Triggers: {item.triggerWords.join(", ") || "None required"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            persistStack(
                              activeStack.map((x) =>
                                x.id === item.id ? { ...x, injectTriggers: !x.injectTriggers } : x
                              )
                            )
                          }
                          className={`shrink-0 rounded border px-2 py-1 text-[10px] font-semibold ${
                            item.injectTriggers
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                              : "border-[#E5E2DA] bg-white text-[#5E5C55]"
                          }`}
                        >
                          Auto-Triggers: {item.injectTriggers ? "ON" : "OFF"}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* DeepSeek AI Prompt Builder (SFW & 18+ Uncensored NSFW) */}
          <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[#161614]">
                  <Bot className="h-4 w-4 text-[#C84B31]" />
                  Codex &amp; DeepSeek AI Prompt Builder (SFW &amp; 18+ Uncensored NSFW)
                </h3>
                <p className="text-xs text-[#5E5C55]">
                  Generates model-tailored prompts with your active LoRA trigger words using OpenAI Codex CLI, DeepSeek Chat/R1, or local Ollama uncensored fallback.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDsMode("sfw")}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    dsMode === "sfw"
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
                  }`}
                >
                  SFW Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!ageVerified18Plus) {
                      setPendingNsfwMode("all_nsfw");
                      setAgeConfirmChecked(false);
                      setAgeModalOpen(true);
                      return;
                    }
                    setDsMode("nsfw");
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    dsMode === "nsfw"
                      ? "border-[#9E2A1C] bg-[#9E2A1C] text-white"
                      : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
                  }`}
                >
                  {!ageVerified18Plus && <Lock className="h-3 w-3" />}
                  18+ NSFW Uncensored
                </button>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-12 items-end">
              <div className="md:col-span-6">
                <label htmlFor="ds-lora-idea" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  Scene Concept / Draft Prompt
                </label>
                <textarea
                  id="ds-lora-idea"
                  aria-label="Scene Concept or Draft Prompt"
                  rows={2}
                  value={dsIdea}
                  onChange={(e) => setDsIdea(e.target.value)}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ds-lora-arch" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  Target Architecture
                </label>
                <select
                  id="ds-lora-arch"
                  aria-label="Target Architecture"
                  value={dsArch}
                  onChange={(e) => setDsArch(e.target.value)}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
                >
                  <option value="Flux.1 D">Flux.1 D</option>
                  <option value="ZImageTurbo">Z-Image-Turbo (MLX)</option>
                  <option value="Wan Video">Wan 2.2 Video</option>
                  <option value="LTXV">LTX-2.3 Video</option>
                  <option value="SDXL 1.0">SDXL 1.0</option>
                  <option value="Pony">Pony Diffusion V6</option>
                  <option value="Illustrious">Illustrious XL</option>
                  <option value="Higgsfield">Higgsfield Cinema 4</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ds-lora-backend" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  DeepSeek Engine
                </label>
                <select
                  id="ds-lora-backend"
                  aria-label="DeepSeek Engine"
                  value={dsBackend}
                  onChange={(e) => setDsBackend(e.target.value as typeof dsBackend)}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
                >
                  <option value="auto">Auto (DeepSeek -&gt; Codex -&gt; Ollama)</option>
                  <option value="codex">OpenAI Codex Subscription (CLI · $0)</option>
                  <option value="deepseek">DeepSeek Chat API</option>
                  <option value="deepseek_r1">DeepSeek R1 Reasoner</option>
                  <option value="ollama">Local Ollama ({dsStatus.preferredOllamaModel || "local"})</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#5E5C55]">
                {dsStatus.codexAvailable ? "Codex CLI Ready · " : ""}
                {dsStatus.deepseekConfigured
                  ? "DeepSeek Cloud API Configured"
                  : dsStatus.ollamaAvailable
                    ? `Local Ollama Ready (${dsStatus.preferredOllamaModel})`
                    : "Configure DEEPSEEK_API_KEY in Settings -> Models or run Ollama"}
              </span>
              <button
                type="button"
                onClick={handleGenerateDeepSeekPrompt}
                disabled={dsGenerating || !dsIdea.trim()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50"
              >
                {dsGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#C84B31]" />}
                Generate Prompt with {dsBackend === "codex" ? "Codex" : "DeepSeek / AI"}
              </button>
            </div>

            {dsResult && (
              <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#161614]">
                    Generated via {dsResult.backendUsed} ({dsResult.modelUsed})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(dsResult.positivePrompt);
                        setStatusMsg("Copied positive prompt.");
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-medium"
                    >
                      <Copy className="h-3 w-3" /> Copy Positive
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(dsResult.negativePrompt);
                        setStatusMsg("Copied negative prompt.");
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-medium"
                    >
                      <Copy className="h-3 w-3" /> Copy Negative
                    </button>
                    <button
                      type="button"
                      onClick={sendCraftedPromptToCinemaStudio}
                      className="inline-flex items-center gap-1 rounded bg-[#C84B31] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#b03e26]"
                    >
                      <Sparkles className="h-3 w-3" /> Send to Cinema Studio Director
                    </button>
                  </div>
                </div>
                <p className="rounded border border-[#E5E2DA] bg-white p-2.5 leading-relaxed text-[#161614]">
                  {dsResult.positivePrompt}
                </p>
                {dsResult.negativePrompt && (
                  <p className="font-mono text-[11px] text-[#5E5C55]">
                    <strong>Negative:</strong> {dsResult.negativePrompt}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Add Custom HuggingFace Repo or Direct Model URL */}
          <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-semibold text-[#161614]">
              Add Custom Hugging Face Repo or Direct Safetensors URL
            </h3>
            <div className="grid gap-3 md:grid-cols-12 items-end">
              <div className="md:col-span-4">
                <label htmlFor="custom-lora-ref" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  HF Repo (org/model) or HTTPS URL
                </label>
                <input
                  id="custom-lora-ref"
                  aria-label="HF Repo or Direct HTTPS URL"
                  type="text"
                  value={customRef}
                  onChange={(e) => setCustomRef(e.target.value)}
                  placeholder="strangerzonehf/Flux-Super-Realism-LoRA"
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="custom-lora-name" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  Display Name
                </label>
                <input
                  id="custom-lora-name"
                  aria-label="Display Name"
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Super Realism LoRA"
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="custom-lora-base" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  Base Model
                </label>
                <select
                  id="custom-lora-base"
                  aria-label="Custom Base Model"
                  value={customBase}
                  onChange={(e) => setCustomBase(e.target.value)}
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1.5 text-xs"
                >
                  {BASE_MODEL_OPTIONS.filter((b) => b.value !== "ALL").map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label htmlFor="custom-lora-triggers" className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                  Trigger Words (comma separated)
                </label>
                <input
                  id="custom-lora-triggers"
                  aria-label="Trigger Words"
                  type="text"
                  value={customTriggers}
                  onChange={(e) => setCustomTriggers(e.target.value)}
                  placeholder="film grain, chiaroscuro"
                  className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <label htmlFor="custom-lora-w" className="text-[11px] text-[#5E5C55]">
                    Weight ({customWeight})
                  </label>
                  <input
                    id="custom-lora-w"
                    aria-label="Default Weight"
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={customWeight}
                    onChange={(e) => setCustomWeight(Number(e.target.value))}
                    className="w-24 accent-[#C84B31]"
                  />
                </div>
                {ageVerified18Plus && (
                  <label htmlFor="custom-lora-nsfw" className="inline-flex items-center gap-1.5 text-xs text-[#9E2A1C]">
                    <input
                      id="custom-lora-nsfw"
                      aria-label="Mark as 18+ NSFW"
                      type="checkbox"
                      checked={customNsfw}
                      onChange={(e) => setCustomNsfw(e.target.checked)}
                    />
                    Mark as 18+ NSFW
                  </label>
                )}
              </div>
              <button
                type="button"
                onClick={handleAddCustomRemote}
                disabled={!customRef.trim()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> Add to Active Stack
              </button>
            </div>
          </div>

          {/* Local Disk Inventory */}
          <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#161614]">
                  Local Disk Library ({filteredInstalled.length} files)
                </h3>
                {storagePaths.libraryRoot && (
                  <p className="font-mono text-[10px] text-[#8A877E]">{storagePaths.libraryRoot}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {(["all", "sfw", ...(ageVerified18Plus ? ["nsfw"] : [])] as Array<"all" | "sfw" | "nsfw">).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLibFilter(f)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase ${
                      libFilter === f
                        ? "border-[#161614] bg-[#161614] text-white"
                        : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={refreshLocalState}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#161614]"
                >
                  <RefreshCw className="h-3 w-3" /> Rescan
                </button>
              </div>
            </div>

            {filteredInstalled.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E5E2DA] bg-[#FAF9F6] p-6 text-center text-xs text-[#5E5C55]">
                No local LoRA or model files downloaded yet. Download any model from the{" "}
                <strong>Browse Civitai &amp; Hubs</strong> tab to store it locally and symlink it into ComfyUI automatically.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredInstalled.map((rec) => {
                  const stacked = isInActiveStack(rec.id) || isInActiveStack(rec.filename);
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-col justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-[#161614]">{rec.name}</span>
                            <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#5E5C55] border border-[#E5E2DA]">
                              {rec.category} · {rec.baseModel}
                            </span>
                            {rec.comfyLinked && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                                ComfyUI Linked
                              </span>
                            )}
                            {rec.nsfw && (
                              <span className="rounded bg-[#9E2A1C] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                18+
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate font-mono text-[10px] text-[#8A877E]">
                            {rec.filename} ({rec.sizeMb} MB)
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleInstalledInStack(rec)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                              stacked
                                ? "border-[#C84B31] bg-[#FDF6F4] text-[#C84B31]"
                                : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
                            }`}
                          >
                            {stacked ? "In Stack" : "+ Stack"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInstalled(rec.id, rec.name)}
                            aria-label={`Delete ${rec.name}`}
                            className="rounded p-1.5 text-[#8A877E] hover:text-[#9E2A1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: ONLINE MODEL & LORA REPOSITORIES (10) ==================== */}
      {subTab === "repos" && (
        <div className="grid gap-4 md:grid-cols-2">
          {repositories.map((repo) => (
            <div key={repo.id} className="flex flex-col justify-between rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#161614]">{repo.name}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        repo.apiSupport !== "directory"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-[#FAF9F6] text-[#5E5C55] border border-[#E5E2DA]"
                      }`}
                    >
                      {repo.apiSupport === "live_api"
                        ? "Live In-App Search"
                        : repo.apiSupport === "live_index"
                          ? "Live Catalog Sync"
                          : "External Hub"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        repo.nsfwSupport === "Full (Toggleable)"
                          ? "bg-[#FDF2F0] text-[#9E2A1C] border border-[#E7B7AE]"
                          : "bg-[#FAF9F6] text-[#5E5C55] border border-[#E5E2DA]"
                      }`}
                    >
                      NSFW: {repo.nsfwSupport}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#5E5C55]">{repo.strengths}</p>
                <p className="text-[11px] text-[#161614]">
                  <strong>Best for:</strong> {repo.bestFor}
                </p>
                <div className="flex flex-wrap gap-1">
                  {repo.architectures.map((arch) => (
                    <span
                      key={arch}
                      className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[10px] text-[#5E5C55]"
                    >
                      {arch}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-[#8A877E]">{repo.notes}</p>
              </div>
              <div className="flex items-center gap-2 border-t border-[#F0EDE6] pt-3">
                {repo.liveSource && (
                  <button
                    type="button"
                    onClick={() => {
                      setSource(repo.liveSource!);
                      setSubTab("browse");
                      runSearch({ src: repo.liveSource!, cursor: null });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31]"
                  >
                    <Search className="h-3.5 w-3.5" /> Search {repo.name} Inside Studio
                  </button>
                )}
                <a
                  href={repo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                >
                  Open Site <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ==================== TAB 4: CURATED USE-CASE PACKS ==================== */}
      {subTab === "packs" && (
        <div className="grid gap-4 md:grid-cols-2">
          {curatedPacks.map((pk) => {
            const locked = pk.nsfwRequired && !ageVerified18Plus;
            return (
              <div
                key={pk.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C84B31]">
                      {pk.useCase} · Rec. Weight {pk.recommendedWeight}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        pk.nsfwRequired ? "bg-[#9E2A1C] text-white" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {pk.nsfwRequired ? "18+ NSFW" : "SFW"}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#161614]">{pk.title}</h3>
                  <p className="text-xs text-[#5E5C55]">{pk.subtitle}</p>
                  <p className="text-[11px] text-[#8A877E]">{pk.notes}</p>
                </div>
                <div className="border-t border-[#F0EDE6] pt-3">
                  {locked ? (
                    <button
                      type="button"
                      onClick={() => handleSelectNsfwFilter(pk.nsfwFilter)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#9E2A1C]/40 bg-[#FDF2F0] px-3 py-1.5 text-xs font-semibold text-[#9E2A1C] hover:bg-[#9E2A1C] hover:text-white"
                    >
                      <Lock className="h-3.5 w-3.5" /> Verify 18+ to Browse Pack
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSource(pk.source);
                        setQuery(pk.query);
                        setModelType(pk.modelType);
                        setBaseModel(pk.baseModel);
                        setSort(pk.sort);
                        setNsfwFilter(pk.nsfwFilter);
                        setSubTab("browse");
                        runSearch({
                          src: pk.source,
                          q: pk.query,
                          mType: pk.modelType,
                          bModel: pk.baseModel,
                          s: pk.sort,
                          nsfwMode: pk.nsfwFilter,
                          verified: ageVerified18Plus,
                          cursor: null,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31]"
                    >
                      <Search className="h-3.5 w-3.5" /> Browse Pack on {pk.source}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== MODAL 1: 18+ AGE VERIFICATION GATE ==================== */}
      {ageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => {
            setAgeModalOpen(false);
            setPendingNsfwMode(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="18+ Age Verification and Content Policy"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#9E2A1C]">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <h3 className="text-base font-semibold text-[#161614]">
                  18+ Adult Content Verification
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close age verification dialog"
                onClick={() => {
                  setAgeModalOpen(false);
                  setPendingNsfwMode(null);
                }}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] p-3 text-xs leading-relaxed text-[#161614] space-y-1.5">
              <p className="font-semibold text-[#9E2A1C]">Mandatory Safety Guardrails Always Active:</p>
              <ul className="list-disc pl-4 space-y-1 text-[#5E5C55]">
                <li>Adult LoRAs &amp; models are restricted exclusively to adults 18 years or older.</li>
                <li>Server-side hard blocks permanently exclude minor/underage tags and non-consensual real-person (POI) likenesses.</li>
                <li>NSFW preview thumbnails remain blurred by default until you click to inspect.</li>
              </ul>
            </div>

            <label
              htmlFor="confirm-18-plus-check"
              className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs text-[#161614]"
            >
              <input
                id="confirm-18-plus-check"
                aria-label="Confirm 18 years or older"
                type="checkbox"
                checked={ageConfirmChecked}
                onChange={(e) => setAgeConfirmChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm that I am at least <strong>18 years old</strong>, and will use uncensored models strictly for legal, consensual, fictional adult creative work.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAgeModalOpen(false);
                  setPendingNsfwMode(null);
                }}
                className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#5E5C55]"
              >
                Stay in SFW Mode
              </button>
              <button
                type="button"
                disabled={!ageConfirmChecked}
                onClick={handleConfirmAgeVerification}
                className="rounded-md bg-[#9E2A1C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#822115] disabled:opacity-40"
              >
                Confirm 18+ &amp; Unlock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 2: MODEL VERSIONS & DETAILS ==================== */}
      {inspectItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setInspectItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={inspectItem.name}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-[#161614]">{inspectItem.name}</h3>
                <p className="text-[11px] text-[#5E5C55]">
                  {inspectItem.source.toUpperCase()} · by {inspectItem.creator} · Rating: {inspectItem.ratingLabel}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close model details"
                onClick={() => setInspectItem(null)}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {inspectItem.description && (
                <p className="text-xs leading-relaxed text-[#5E5C55]">{inspectItem.description}</p>
              )}
              {inspectItem.versions && inspectItem.versions.length > 0 && (
                <div className="space-y-2">
                  <label htmlFor="inspect-version-select" className="block text-xs font-semibold text-[#161614]">
                    Select Model Version / Architecture
                  </label>
                  <select
                    id="inspect-version-select"
                    aria-label="Select Model Version"
                    value={selectedVersion?.id || ""}
                    onChange={(e) =>
                      setSelectedVersion(inspectItem.versions?.find((v) => v.id === e.target.value) || null)
                    }
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs"
                  >
                    {inspectItem.versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} · {v.baseModel} ({v.fileSizeMb} MB)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs space-y-1.5">
                <div>
                  <strong>File:</strong>{" "}
                  <span className="font-mono text-[11px]">{selectedVersion?.fileName || inspectItem.fileName}</span>
                </div>
                <div>
                  <strong>Trigger Words:</strong>{" "}
                  <span className="font-mono text-[11px]">
                    {(selectedVersion?.trainedWords?.length
                      ? selectedVersion.trainedWords
                      : inspectItem.trainedWords
                    ).join(", ") || "None"}
                  </span>
                </div>
                {(selectedVersion?.sha256 || inspectItem.sha256) && (
                  <div className="truncate">
                    <strong>SHA256:</strong>{" "}
                    <span className="font-mono text-[10px]">{selectedVersion?.sha256 || inspectItem.sha256}</span>
                  </div>
                )}
              </div>

              {inspectItem.nsfw && !keyStatus.civitaiConfigured && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    Some 18+ or early-access Civitai downloads require your personal <code>CIVITAI_API_KEY</code> in Settings -&gt; Models.
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DA] bg-[#FAF9F6] px-5 py-3">
              <a
                href={inspectItem.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5E5C55] hover:text-[#161614]"
              >
                View on {inspectItem.source} <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    toggleRemoteInStack(inspectItem, selectedVersion);
                    setInspectItem(null);
                  }}
                  className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                >
                  + Add Version to Stack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    startDownloadItem({
                      name: inspectItem.name,
                      downloadUrl: selectedVersion?.downloadUrl || inspectItem.downloadUrl,
                      fileName: selectedVersion?.fileName || inspectItem.fileName,
                      category: inspectItem.category,
                      baseModel: selectedVersion?.baseModel || inspectItem.baseModel,
                      triggerWords:
                        selectedVersion?.trainedWords?.length
                          ? selectedVersion.trainedWords
                          : inspectItem.trainedWords,
                      nsfw: inspectItem.nsfw,
                      nsfwLevel: inspectItem.nsfwLevel,
                      source: inspectItem.source,
                      sourceUrl: inspectItem.pageUrl,
                      previewUrl: inspectItem.previewUrl,
                      sha256: selectedVersion?.sha256 || inspectItem.sha256,
                    });
                    setInspectItem(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26]"
                >
                  <Download className="h-3.5 w-3.5" /> Download Selected Version
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 3: HUGGING FACE REPO FILE INSPECTOR ==================== */}
      {hfModalRepo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setHfModalRepo(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Hugging Face Files: ${hfModalRepo.id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-[#161614]">{hfModalRepo.id.replace(/^hf:/, "")}</h3>
                <p className="text-[11px] text-[#5E5C55]">Select exact .safetensors / weight file to download</p>
              </div>
              <button
                type="button"
                aria-label="Close Hugging Face file picker"
                onClick={() => setHfModalRepo(null)}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              {loadingHfFiles ? (
                <div className="flex items-center justify-center py-8 text-xs text-[#5E5C55] gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" /> Reading repository tree...
                </div>
              ) : hfFiles.length === 0 ? (
                <p className="text-xs text-[#5E5C55]">No downloadable weight files (.safetensors/.ckpt/.pth/.gguf) found in root tree.</p>
              ) : (
                hfFiles.map((f) => (
                  <div
                    key={f.path}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono font-semibold text-[#161614]">{f.path}</div>
                      <div className="text-[11px] text-[#5E5C55]">{f.sizeMb} MB</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        startDownloadItem({
                          name: `${hfModalRepo.name} (${f.fileName})`,
                          downloadUrl: f.downloadUrl,
                          fileName: f.fileName,
                          category: hfModalRepo.category,
                          baseModel: hfModalRepo.baseModel,
                          nsfw: hfModalRepo.nsfw,
                          nsfwLevel: hfModalRepo.nsfwLevel,
                          source: "huggingface",
                          sourceUrl: hfModalRepo.pageUrl,
                        });
                        setHfModalRepo(null);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#161614] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#C84B31]"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
