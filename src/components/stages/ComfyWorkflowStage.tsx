"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Copy,
  Dices,
  Download,
  ExternalLink,
  GitBranch,
  Layers,
  Loader2,
  Maximize2,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
  Trophy,
  Wand2,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import type { ActiveLoraEntry } from "@/lib/lora-registry";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  onNavigateStage?: (stage: StudioStage) => void;
}

interface ComfyWorkflowPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  recommendedHost: string;
  defaults: {
    cfg: number;
    steps: number;
    controlWeight: number;
    denoise: number;
    negativePrompt: string;
  };
  nodesSummary: string[];
  workflowJson: Record<string, unknown>;
}

export function ComfyWorkflowStage({ bundle, onNavigateStage }: Props) {
  const projectId = bundle.project.id;
  const [subTab, setSubTab] = useState<"workflow" | "visual_graph">("workflow");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<{
    installed: boolean;
    running: boolean;
    comfyUrl: string;
  } | null>(null);
  const [workflows, setWorkflows] = useState<ComfyWorkflowPreset[]>([]);
  const [selectedWfId, setSelectedWfId] = useState("cpp_v2v_ltx23_union");
  const [prompt, setPrompt] = useState(
    "Túrin Turambar in gilded Dragon-helm and black armor confronts the colossal wingless bronze dragon Glaurung on the burning bridge of Nargothrond, painterly Alan Lee and John Howe chiaroscuro."
  );
  const [negativePrompt, setNegativePrompt] = useState(
    "wings, feathered wings, bat wings, blurry, morphing, extra limbs, text, watermark"
  );
  const [cfg, setCfg] = useState(3.5);
  const [steps, setSteps] = useState(20);
  const [controlWeight, setControlWeight] = useState(0.85);
  const [denoise, setDenoise] = useState(0.92);
  const [seed, setSeed] = useState(42);
  const [controlVideos, setControlVideos] = useState<Array<{ label: string; relPath: string }>>([]);
  const [characterRefs, setCharacterRefs] = useState<Array<{ label: string; relPath: string }>>([]);
  const [selectedControlVideo, setSelectedControlVideo] = useState("");
  const [selectedCharRef, setSelectedCharRef] = useState("");
  const [activePreset, setActivePreset] = useState<{
    id: string;
    name: string;
    negativePrompt?: string;
    cfg?: number;
    controlWeight?: number;
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showJsonPanel, setShowJsonPanel] = useState(false);
  const [activeLoras, setActiveLoras] = useState<ActiveLoraEntry[]>([]);
  const [ctrlPreview, setCtrlPreview] = useState<{ src: string; title: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cRes = await fetch(`/api/comfyui?projectId=${encodeURIComponent(projectId)}`);
      const cData = await cRes.json();
      if (cData.ok) {
        setStatus(cData.status);
        setWorkflows(cData.workflows || []);
        const cv = (cData.controlVideos || []) as Array<{ label: string; relPath: string }>;
        const cr = (cData.characterRefs || []) as Array<{ label: string; relPath: string }>;
        setControlVideos(cv);
        setCharacterRefs(cr);
        if (cv.length) {
          setSelectedControlVideo((prev) => prev || cv[0].relPath);
        }
        if (cr.length) {
          setSelectedCharRef((prev) => prev || cr[0].relPath);
        }
        if (cData.activePreset) {
          setActivePreset(cData.activePreset);
        }
        if (Array.isArray(cData.activeLoras)) {
          setActiveLoras(cData.activeLoras);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeWf = workflows.find((w) => w.id === selectedWfId) || workflows[0];

  const handleSelectWorkflow = (wf: ComfyWorkflowPreset) => {
    setSelectedWfId(wf.id);
    setCfg(wf.defaults.cfg);
    setSteps(wf.defaults.steps);
    setControlWeight(wf.defaults.controlWeight);
    setDenoise(wf.defaults.denoise);
    setNegativePrompt(wf.defaults.negativePrompt);
  };

  const handleStartComfy = async () => {
    setBusy("start");
    setMsg(null);
    try {
      const res = await fetch("/api/comfyui", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
      });
      const data = await res.json();
      setMsg(data.message || data.error);
      setTimeout(load, 2500);
    } finally {
      setBusy(null);
    }
  };

  const handleRunWorkflow = async () => {
    if (!activeWf) return;
    setBusy("run");
    setMsg(null);
    try {
      const res = await fetch("/api/comfyui", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "queue_workflow",
          projectId,
          workflowId: activeWf.id,
          params: {
            prompt,
            negativePrompt,
            cfg,
            steps,
            controlWeight,
            denoise,
            seed,
            controlVideo: selectedControlVideo || undefined,
            characterRef: selectedCharRef || undefined,
          },
        }),
      });
      const data = await res.json();
      setMsg(data.message || (data.queuedToComfy ? "Queued workflow directly to ComfyUI (:8188)!" : "Compiled workflow graph ready."));
    } finally {
      setBusy(null);
    }
  };

  const compileCurrentGraphJson = () => {
    if (!activeWf) return "{}";
    const filled = JSON.stringify(activeWf.workflowJson, null, 2)
      .replaceAll("{{PROMPT}}", prompt.replace(/"/g, '\\"'))
      .replaceAll("{{NEGATIVE_PROMPT}}", negativePrompt.replace(/"/g, '\\"'))
      .replaceAll('"{{CFG}}"', String(cfg))
      .replaceAll('"{{STEPS}}"', String(steps))
      .replaceAll('"{{CONTROL_WEIGHT}}"', String(controlWeight))
      .replaceAll('"{{DENOISE}}"', String(denoise))
      .replaceAll('"{{SEED}}"', String(seed))
      .replaceAll("{{CONTROL_VIDEO}}", selectedControlVideo.replace(/"/g, '\\"'))
      .replaceAll("{{START_FRAME}}", selectedCharRef.replace(/"/g, '\\"'))
      .replaceAll("{{END_FRAME}}", selectedCharRef.replace(/"/g, '\\"'));
    if (!activeLoras.length) return filled;
    const graph = JSON.parse(filled) as Record<string, Record<string, unknown>>;
    let prevModel: [string, number] | string = ["MODEL_BASE", 0];
    let prevClip: [string, number] | string = ["CLIP_BASE", 1];
    activeLoras.forEach((lora, idx) => {
      const nodeId = String(90 + idx);
      graph[nodeId] = {
        class_type: "LoraLoader",
        inputs: {
          lora_name: lora.filename,
          strength_model: lora.weight,
          strength_clip: lora.clipWeight ?? lora.weight,
          model: prevModel,
          clip: prevClip,
        },
      };
      prevModel = [nodeId, 0];
      prevClip = [nodeId, 1];
    });
    return JSON.stringify(graph, null, 2);
  };

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(compileCurrentGraphJson());
    setCopiedJson(true);
    setMsg("Copied parameterized ComfyUI API JSON to clipboard!");
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const handleDownloadJson = () => {
    if (!activeWf) return;
    const blob = new Blob([compileCurrentGraphJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeWf.id}-comfyui.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyActivePreset = () => {
    if (!activePreset) return;
    if (activePreset.negativePrompt) setNegativePrompt(activePreset.negativePrompt);
    if (typeof activePreset.cfg === "number") setCfg(activePreset.cfg);
    if (typeof activePreset.controlWeight === "number") setControlWeight(activePreset.controlWeight);
    setMsg(`Applied Studio Preset "${activePreset.name}" parameters!`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-[#8A877E] gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" /> Loading ComfyUI Pro Backend Workflow...
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[#161614]">
      {/* Header */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <GitBranch className="h-3.5 w-3.5" />
              <span>Backend Workflow · ComfyUI Pro Node Engine</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  status?.running
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                {status?.running
                  ? "ComfyUI Live (:8188)"
                  : status?.installed
                    ? "Installed (Stopped)"
                    : "Ready to Connect (:8188)"}
              </span>
            </div>
            <h2 className="mt-1 font-editorial text-2xl font-normal text-[#161614]">
              Visual Node Workflows, Negative Prompts &amp; Multi-ControlNet
            </h2>
            <p className="mt-1 text-xs text-[#5E5C55] max-w-3xl">
              Control CFG, negative prompts (e.g. strictly wingless Glaurung), Multi-ControlNet from your
              C++ 3D Motion Guide, and PuLID face lock—or click <strong>Visual Node Graph</strong> to jump
              straight into the interactive ComfyUI canvas, then compare outputs inside <strong>Showdown</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateStage && (
              <button
                type="button"
                onClick={() => onNavigateStage("showdown")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#C84B31]/40 bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:bg-[#C84B31] hover:text-white transition"
              >
                <Trophy className="h-3.5 w-3.5" />
                Open Showdown Lab
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
            <button
              onClick={handleStartComfy}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
            >
              {busy === "start" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Start ComfyUI (:8188)
            </button>
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* Sub-Navigation + Active Studio Preset Pill */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DA] pt-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["workflow", "Pro Workflow Controls", Sliders],
                ["visual_graph", "Visual Node Graph (ComfyUI Canvas)", GitBranch],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition ${
                  subTab === id
                    ? "bg-[#161614] text-white"
                    : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
          {activePreset && (
            <div className="flex items-center gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-[11px]">
              <span className="text-[#5E5C55]">
                Active Preset: <strong className="text-[#161614]">{activePreset.name}</strong>
              </span>
              <button
                type="button"
                onClick={handleApplyActivePreset}
                className="inline-flex items-center gap-1 rounded bg-[#161614] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
              >
                <Wand2 className="h-2.5 w-2.5" /> Apply
              </button>
            </div>
          )}
        </div>

        {/* Active Project LoRA Stack Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-semibold text-[#161614]">
              <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
              Active LoRA Stack ({activeLoras.length}):
            </span>
            {activeLoras.length === 0 ? (
              <span className="text-[#8A877E]">None stacked — browse Civitai &amp; Hugging Face in Models &amp; LoRAs.</span>
            ) : (
              activeLoras.map((l) => (
                <span
                  key={l.id}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E2DA] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#161614]"
                >
                  {l.name}
                  <span className="font-mono text-[10px] text-[#C84B31]">:{l.weight}</span>
                </span>
              ))
            )}
          </div>
          {onNavigateStage && (
            <button
              type="button"
              onClick={() => onNavigateStage("lora_manager")}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#C84B31]"
            >
              Open Models &amp; LoRAs <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* TAB 1: PRO WORKFLOW CONTROLS */}
      {subTab === "workflow" && activeWf && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-2.5">
            {workflows.map((wf) => (
              <button
                key={wf.id}
                onClick={() => handleSelectWorkflow(wf)}
                className={`w-full text-left rounded-xl border p-3.5 transition ${
                  wf.id === activeWf.id
                    ? "border-[#C84B31] bg-white shadow-xs"
                    : "border-[#E5E2DA] bg-[#FAF9F5] hover:bg-white"
                }`}
              >
                <div className="text-xs font-semibold text-[#161614]">{wf.name}</div>
                <div className="mt-1 text-[11px] text-[#5E5C55]">{wf.description}</div>
                <div className="mt-2 font-mono text-[10px] text-[#C84B31]">{wf.recommendedHost}</div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#161614]">{activeWf.name}</h3>
                <p className="text-xs text-[#8A877E]">{activeWf.nodesSummary.join(" → ")}</p>
              </div>
              <button
                onClick={() => setSubTab("visual_graph")}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#C84B31]"
              >
                <GitBranch className="h-3.5 w-3.5 text-[#C84B31]" /> View Node Graph
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3">
                <div>
                  <label htmlFor="comfy-ctrl-vid" className="text-[11px] font-semibold uppercase text-[#5E5C55]">
                    Control Video (C++ 3D Guide / Depth MP4)
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <select
                      id="comfy-ctrl-vid"
                      value={selectedControlVideo}
                      onChange={(e) => setSelectedControlVideo(e.target.value)}
                      className="min-w-0 flex-1 truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                    >
                      <option value="">None (Prompt-only workflow)</option>
                      {controlVideos.map((cv) => (
                        <option key={cv.relPath} value={cv.relPath}>
                          {cv.label}
                        </option>
                      ))}
                    </select>
                    {selectedControlVideo && (
                      <button
                        type="button"
                        onClick={() =>
                          setCtrlPreview({
                            src: mediaUrl(selectedControlVideo) || "",
                            title: selectedControlVideo.split("/").pop() || "Control Video",
                          })
                        }
                        aria-label="Preview selected control video"
                        className="shrink-0 rounded-md border border-[#E5E2DA] bg-white p-1.5 text-[#161614] hover:border-[#C84B31]"
                        title="Preview Control Video"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex min-w-0 items-end gap-2.5 overflow-hidden">
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <label htmlFor="comfy-char-ref" className="block truncate text-[11px] font-semibold uppercase text-[#5E5C55]">
                      Character Continuity Lock Ref
                    </label>
                    <select
                      id="comfy-char-ref"
                      value={selectedCharRef}
                      onChange={(e) => setSelectedCharRef(e.target.value)}
                      className="mt-1 w-full min-w-0 truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                    >
                      <option value="">None</option>
                      {characterRefs.map((cr) => (
                        <option key={cr.relPath} value={cr.relPath}>
                          {cr.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedCharRef && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mediaUrl(selectedCharRef)}
                      alt="Selected character reference"
                      className="h-10 w-10 shrink-0 rounded border border-[#E5E2DA] object-cover bg-white"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase text-[#5E5C55]">Positive Prompt</label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] p-2.5 text-xs text-[#161614]"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold uppercase text-[#C84B31]">
                  Negative Prompt (Real CFG Exclusion — e.g. no wings)
                </label>
                <textarea
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] p-2.5 text-xs text-[#161614]"
                />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div>
                  <label className="text-[11px] text-[#5E5C55]">CFG: <b>{cfg}</b></label>
                  <input type="range" min={1} max={10} step={0.5} value={cfg} onChange={(e) => setCfg(Number(e.target.value))} className="w-full" />
                </div>
                <div>
                  <label className="text-[11px] text-[#5E5C55]">Steps: <b>{steps}</b></label>
                  <input type="range" min={4} max={40} step={2} value={steps} onChange={(e) => setSteps(Number(e.target.value))} className="w-full" />
                </div>
                <div>
                  <label className="text-[11px] text-[#5E5C55]">ControlNet: <b>{controlWeight}</b></label>
                  <input type="range" min={0} max={1} step={0.05} value={controlWeight} onChange={(e) => setControlWeight(Number(e.target.value))} className="w-full" />
                </div>
                <div>
                  <label className="text-[11px] text-[#5E5C55]">Denoise: <b>{denoise}</b></label>
                  <input type="range" min={0.1} max={1} step={0.05} value={denoise} onChange={(e) => setDenoise(Number(e.target.value))} className="w-full" />
                </div>
                <div>
                  <label htmlFor="comfy-seed-in" className="text-[11px] text-[#5E5C55]">Seed</label>
                  <div className="mt-0.5 flex items-center gap-1">
                    <input
                      id="comfy-seed-in"
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value))}
                      className="min-w-0 flex-1 rounded border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setSeed(Math.floor(1 + Math.random() * 999999))}
                      aria-label="Randomize seed"
                      title="Randomize seed"
                      className="rounded border border-[#E5E2DA] bg-[#FAF9F5] p-1 text-[#161614] hover:border-[#C84B31]"
                    >
                      <Dices className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                onClick={handleRunWorkflow}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
              >
                {busy === "run" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Execute ComfyUI Workflow
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-medium text-[#161614] hover:border-[#161614]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedJson ? "Copied JSON" : "Copy API JSON"}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-medium text-[#161614] hover:border-[#161614]"
              >
                <Download className="h-3.5 w-3.5" /> Download JSON
              </button>
              <button
                type="button"
                onClick={() => setShowJsonPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              >
                <Code2 className="h-3.5 w-3.5" /> {showJsonPanel ? "Hide Compiled JSON" : "Inspect Compiled JSON"}
              </button>
            </div>
            {showJsonPanel && (
              <pre className="max-h-56 overflow-auto rounded-lg border border-[#E5E2DA] bg-[#161614] p-3 font-mono text-[11px] text-zinc-100">
                {compileCurrentGraphJson()}
              </pre>
            )}
          </div>
        </div>
      )}

      <MediaPreviewModal
        open={Boolean(ctrlPreview)}
        src={ctrlPreview?.src}
        title={ctrlPreview?.title}
        kind="video"
        onClose={() => setCtrlPreview(null)}
      />

      {/* TAB 2: LIVE VISUAL COMFYUI NODE GRAPH */}
      {subTab === "visual_graph" && (
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-[#161614]">
              Live ComfyUI Visual Workflow Editor ({status?.comfyUrl || "http://127.0.0.1:8188"})
            </div>
            <a
              href={status?.comfyUrl || "http://127.0.0.1:8188"}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              Open Full Tab <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          {status?.running ? (
            <iframe
              src={status.comfyUrl}
              className="h-[640px] w-full rounded-lg border border-[#E5E2DA] bg-black"
              title="ComfyUI Visual Workflow Graph"
            />
          ) : (
            <div className="rounded-lg border border-dashed border-[#E5E2DA] bg-[#FAF9F5] p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#161614]">
                ComfyUI Server (`127.0.0.1:8188`) is not running yet.
              </p>
              <p className="text-xs text-[#5E5C55] max-w-xl mx-auto">
                Click <strong>Start ComfyUI (:8188)</strong> above (or run{" "}
                <code>scripts/setup_windows_comfyui.bat</code> on your Windows RTX 3090 desktop) and the full
                interactive node canvas will render right inside this tab.
              </p>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
