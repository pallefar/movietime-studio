"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Terminal,
} from "lucide-react";
import {
  RECOMMENDED_VIVIX_FLOWS,
  type RecommendedVivixFlow,
} from "@/lib/vivix-flows";

interface VivixPlanResponse {
  ok: boolean;
  episode: { id: string; episodeNumber: number; title: string };
  config: {
    model: string;
    resolution: string;
    aspect: string;
    mode: string;
    useA1: boolean;
  };
  balance: {
    workspaceId?: string;
    wCredits: number;
    aCredits: number;
    wUsdApprox: number;
    aUsdApprox: number;
  } | null;
  summary: {
    shotCount: number;
    totalDurationMin: number;
    vivixClipCount: number;
    ltxBeatEquivalent: number;
    cutReductionFactor: number;
    flowCounts: Record<string, number>;
    estWCredits: number;
    estWUsd: number;
    estACredits: number;
    estAUsd: number;
  };
  shots: Array<{
    shotId: string;
    sceneNumber: number;
    shotNumber: number;
    shotType: string;
    durationSec: number;
    keyframesReady: number;
    refPlatesReady: number;
    flow: string;
    segments: number[];
    ledger: "W" | "A";
    credits: number;
    usd: number;
  }>;
}

interface Props {
  projectId: string;
  episodeId: string;
  episodeNumber: number;
}

const FLOW_BADGE: Record<string, { label: string; cls: string }> = {
  first_last_frame: {
    label: "First+Last KF ($0 ref)",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  first_frame: {
    label: "First Frame + Chain",
    cls: "bg-sky-50 text-sky-800 border-sky-200",
  },
  seamless_loop: {
    label: "Seamless Loop",
    cls: "bg-violet-50 text-violet-800 border-violet-200",
  },
  multimodal_refs: {
    label: "Multimodal Refs",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  avatar_a1: {
    label: "A1 Lip-Sync (A-cr)",
    cls: "bg-rose-50 text-rose-800 border-rose-200",
  },
  text_only: {
    label: "Text-to-Video",
    cls: "bg-stone-100 text-stone-700 border-stone-200",
  },
};

export function VivixFlowPlannerPanel({
  projectId,
  episodeId,
  episodeNumber,
}: Props) {
  const [activeFlowId, setActiveFlowId] = useState<string>("silmarillion_canon_hybrid");
  const [model, setModel] = useState("vivix-w1.2");
  const [resolution, setResolution] = useState("1080p");
  const [aspect, setAspect] = useState("16:9");
  const [mode, setMode] = useState("first_last_frame");
  const [peMode, setPeMode] = useState("enhanced");
  const [audioMode, setAudioMode] = useState("replace");
  const [shotsSpec, setShotsSpec] = useState("1-2");
  const [plan, setPlan] = useState<VivixPlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [runLog, setRunLog] = useState("");
  const [pollingLog, setPollingLog] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const applyFlowPreset = (flow: RecommendedVivixFlow) => {
    setActiveFlowId(flow.id);
    setModel(flow.config.model);
    setResolution(flow.config.resolution);
    setAspect(flow.config.aspect);
    setMode(flow.config.mode);
    setPeMode(flow.config.peMode);
    setAudioMode(flow.config.audioMode);
    setShotsSpec(flow.config.defaultShotsSpec);
    setMsg(`Loaded "${flow.name}" flow preset (${flow.estCostLabel}).`);
    setErr(null);
  };

  const saveAsStudioDefault = async () => {
    const flow =
      RECOMMENDED_VIVIX_FLOWS.find((f) => f.id === activeFlowId) ||
      RECOMMENDED_VIVIX_FLOWS[0];
    setSavingPreset(true);
    setErr(null);
    setMsg(null);
    try {
      const curRes = await fetch("/api/providers");
      const curData = await curRes.json();
      const s = curData.settings;
      if (!s) throw new Error("Failed to read current studio settings");
      const next = {
        ...s,
        vivix: {
          ...(s.vivix || {}),
          videoModel: model,
          resolution,
          peMode,
          conditioningMode: mode,
          chainLastFrame: flow.config.chainLastFrame,
          useA1ForDialogue: flow.config.useA1ForDialogue,
          useRefAudioPacing: flow.config.useRefAudioPacing,
          qaAutoRetry: flow.config.qaAutoRetry,
          audioBlendMode:
            audioMode === "duck"
              ? "duck_native_ambience"
              : audioMode === "keep"
              ? "keep_native"
              : "replace_with_canon",
          maxCreditsPerRun: flow.config.maxCredits,
        },
        capabilityMap: {
          ...s.capabilityMap,
          video: { provider: mode === "avatar_a1" ? "vivix_a1" : "vivix_w1" },
        },
      };
      const putRes = await fetch("/api/providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: next }),
      });
      if (!putRes.ok) throw new Error("Failed to save flow as studio default");
      setMsg(`Saved "${flow.name}" as Local Studio's default video flow!`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingPreset(false);
    }
  };

  const fetchPlan = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({
        episodeId,
        model,
        resolution,
        aspect,
        mode,
      });
      const res = await fetch(`/api/projects/${projectId}/vivix-plan?${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load Vivix flow plan");
      setPlan(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load plan");
    } finally {
      setLoading(false);
    }
  }, [projectId, episodeId, model, resolution, aspect, mode]);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  useEffect(() => {
    if (!pollingLog) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/vivix-plan?runLog=1`);
        const d = await res.json();
        if (d.log) setRunLog(d.log);
      } catch {
        // ignore
      }
    }, 3000);
    return () => clearInterval(id);
  }, [pollingLog, projectId]);

  const launchRun = async (dryRun: boolean) => {
    setLaunching(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/vivix-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episodeNumber,
          shotsSpec,
          model,
          resolution,
          aspect,
          mode,
          peMode,
          audioMode,
          maxCredits: 7000,
          dryRun,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to launch Vivix run");
      setMsg(
        dryRun
          ? `Dry-run started (PID ${data.pid}) — streaming output below.`
          : `Vivix Pilot/Batch started (PID ${data.pid}) for shots "${shotsSpec || "all"}"!`
      );
      setPollingLog(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Launch failed");
    } finally {
      setLaunching(false);
    }
  };

  const wPct =
    plan?.balance && plan.balance.wCredits > 0
      ? Math.min(100, Math.round((plan.summary.estWCredits / plan.balance.wCredits) * 100))
      : 0;
  const fitsW =
    !plan?.balance || plan.summary.estWCredits <= plan.balance.wCredits;

  return (
    <div className="space-y-4">
      {/* 1-Click Recommended Vivix + Hybrid Flow Presets */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#161614]">
              <Sparkles className="h-4 w-4 text-[#C84B31]" />
              Recommended Vivix W1.2 + A1 Production Flows (1-Click Presets)
            </h3>
            <p className="text-xs text-[#5E5C55]">
              Pre-tuned from official docs.vivix.ai best practices (Normal speed = same quality at 2×–4× lower cost, pe_mode=enhanced, 6–8s combat caps, YAVG dimmed-take QA retry).
            </p>
          </div>
          <button
            onClick={saveAsStudioDefault}
            disabled={savingPreset}
            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingPreset ? "Saving..." : "Apply as Studio Default"}
          </button>
        </div>

        <div className="grid gap-2.5 md:grid-cols-3">
          {RECOMMENDED_VIVIX_FLOWS.map((flow) => {
            const selected = activeFlowId === flow.id;
            return (
              <button
                key={flow.id}
                type="button"
                onClick={() => applyFlowPreset(flow)}
                className={`rounded-lg border p-3 text-left transition ${
                  selected
                    ? "border-[#C84B31] bg-[#FDF6F4] ring-1 ring-[#C84B31]"
                    : "border-[#E5E2DA] bg-[#FAF9F6] hover:border-[#161614]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#161614]">
                    {flow.name}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                      flow.ledger === "A"
                        ? "bg-rose-100 text-rose-800"
                        : flow.recommended
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-[#EFECE6] text-[#5E5C55]"
                    }`}
                  >
                    {flow.badge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#5E5C55]">
                  {flow.tagline}
                </p>
                <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#161614]">
                  <span>{flow.estCostLabel}</span>
                  <span className="text-[#8A877E]">
                    {flow.config.aspect} · {flow.config.resolution}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls & Live Balance Header */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#161614]">
              <Film className="h-4 w-4 text-[#C84B31]" />
              Live Pre-Flight Flow Planner &amp; Cost Calculator
            </h3>
            <p className="text-xs text-[#5E5C55]">
              Customize parameters or test a 2-shot pilot before committing credits.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {plan?.balance && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-mono text-emerald-900">
                <strong>{plan.balance.wCredits.toLocaleString()}</strong> W (~${plan.balance.wUsdApprox.toFixed(2)}) ·{" "}
                <strong>{plan.balance.aCredits.toLocaleString()}</strong> A (~${plan.balance.aUsdApprox.toFixed(2)})
              </div>
            )}
            <button
              onClick={fetchPlan}
              disabled={loading}
              className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Flow Parameter Selectors */}
        <div className="grid gap-3 md:grid-cols-6">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5E5C55]">
              Model Tier
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-md border border-[#DDD9CE] bg-[#FAF9F6] px-2 py-1.5 text-xs text-[#161614]"
            >
              <option value="vivix-w1.2">W1.2 Standard ($0.005–$0.015/s)</option>
              <option value="vivix-w1.2-auto">W1.2 Auto-Fastest</option>
              <option value="vivix-w1.2-fast">W1.2 Fast</option>
              <option value="vivix-w1.2-ultrafast">W1.2 Ultra Fast</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5E5C55]">
              Resolution
            </label>
            <select
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              className="w-full rounded-md border border-[#DDD9CE] bg-[#FAF9F6] px-2 py-1.5 text-xs text-[#161614]"
            >
              <option value="720p">720p (Lowest Cost)</option>
              <option value="1080p">1080p Full HD</option>
              <option value="1440p">1440p 2K Cinema</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5E5C55]">
              Aspect Ratio
            </label>
            <select
              value={aspect}
              onChange={(e) => setAspect(e.target.value)}
              className="w-full rounded-md border border-[#DDD9CE] bg-[#FAF9F6] px-2 py-1.5 text-xs text-[#161614]"
            >
              <option value="16:9">16:9 Widescreen Cinema</option>
              <option value="9:16">9:16 Native Vertical Shorts</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5E5C55]">
              Flow Strategy
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full rounded-md border border-[#DDD9CE] bg-[#FAF9F6] px-2 py-1.5 text-xs text-[#161614]"
            >
              <option value="auto">Auto Smart Routing</option>
              <option value="first_last_frame">First+Last KF ($0 ref)</option>
              <option value="first_frame">First Frame + Chain</option>
              <option value="seamless_loop">Seamless Loop</option>
              <option value="multimodal_refs">Multimodal Refs</option>
              <option value="avatar_a1">Vivix-A1 Lip-Sync</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5E5C55]">
              Canon Audio Mix
            </label>
            <select
              value={audioMode}
              onChange={(e) => setAudioMode(e.target.value)}
              className="w-full rounded-md border border-[#DDD9CE] bg-[#FAF9F6] px-2 py-1.5 text-xs text-[#161614]"
            >
              <option value="replace">Locked Canon Only (No Clash)</option>
              <option value="duck">Duck Native Ambience (-31 LUFS)</option>
              <option value="keep">Keep Native Vivix Audio</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5E5C55]">
              Shot Range (Pilot / All)
            </label>
            <input
              type="text"
              value={shotsSpec}
              onChange={(e) => setShotsSpec(e.target.value)}
              placeholder="e.g. 1-2 or blank=all"
              className="w-full rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#161614]"
            />
          </div>
        </div>

        {/* Summary KPI Strip */}
        {plan && (
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#5E5C55]">
                Smoothness / Cut Reduction
              </div>
              <div className="mt-1 text-base font-bold text-[#161614]">
                {plan.summary.cutReductionFactor}× fewer cuts
              </div>
              <div className="text-[11px] text-[#5E5C55]">
                {plan.summary.vivixClipCount} Vivix clips vs {plan.summary.ltxBeatEquivalent} LTX beats
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#5E5C55]">
                Full Episode Est. W-Credits
              </div>
              <div className={`mt-1 text-base font-bold ${fitsW ? "text-emerald-700" : "text-[#C84B31]"}`}>
                {plan.summary.estWCredits.toLocaleString()} W (~${plan.summary.estWUsd.toFixed(2)})
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E2DA]">
                <div
                  className={`h-full ${fitsW ? "bg-emerald-500" : "bg-[#C84B31]"}`}
                  style={{ width: `${wPct}%` }}
                />
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#5E5C55]">
                Est. A1 Lip-Sync (A-Credits)
              </div>
              <div className="mt-1 text-base font-bold text-[#161614]">
                {plan.summary.estACredits.toLocaleString()} A (~${plan.summary.estAUsd.toFixed(2)})
              </div>
              <div className="text-[11px] text-[#5E5C55]">
                Separate A-ledger · multi-speaker a2v
              </div>
            </div>
            <div className="flex flex-col justify-between rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="flex flex-wrap gap-1">
                {Object.entries(plan.summary.flowCounts).map(([k, v]) => {
                  const b = FLOW_BADGE[k] || FLOW_BADGE.text_only;
                  return (
                    <span
                      key={k}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${b.cls}`}
                    >
                      {b.label}: {v}
                    </span>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => launchRun(true)}
                  disabled={launching}
                  className="flex-1 rounded-md border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#161614] hover:border-[#161614]"
                >
                  Dry-Run Log
                </button>
                <button
                  onClick={() => launchRun(false)}
                  disabled={launching}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#C84B31] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#A93B24] disabled:opacity-50"
                >
                  {launching ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  Render {shotsSpec ? `Sh ${shotsSpec}` : "Episode"}
                </button>
              </div>
            </div>
          </div>
        )}

        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-3 py-2 text-xs text-[#9E2A1C]">
            {err}
          </div>
        )}
      </div>

      {/* Live Streaming Pilot Log */}
      {runLog && (
        <div className="rounded-xl border border-[#2C2C2A] bg-[#161614] p-4 text-xs text-[#E5E2DA]">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-amber-300">
              <Terminal className="h-3.5 w-3.5" />
              Live Vivix Flow Runner Output
            </span>
            <button
              onClick={() => setPollingLog((p) => !p)}
              className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/10"
            >
              {pollingLog ? "Auto-Refresh ON" : "Auto-Refresh OFF"}
            </button>
          </div>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
            {runLog}
          </pre>
        </div>
      )}

      {/* Shot-by-Shot Flow Preview Table (first 30 shots) */}
      {plan && plan.shots.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
          <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#161614]">
              <Film className="h-3.5 w-3.5 text-[#C84B31]" />
              Shot-by-Shot Flow Assignment (showing {Math.min(30, plan.shots.length)} of {plan.shots.length})
            </span>
            <span className="font-mono text-[11px] text-[#5E5C55]">
              pe_mode={peMode} · {plan.episode.title}
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#FAF9F6] text-[10px] uppercase text-[#5E5C55]">
                <tr>
                  <th className="px-3 py-2">Shot</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Dur</th>
                  <th className="px-3 py-2">KFs / Refs</th>
                  <th className="px-3 py-2">Vivix Flow</th>
                  <th className="px-3 py-2">Segments</th>
                  <th className="px-3 py-2 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {plan.shots.slice(0, 30).map((s) => {
                  const b = FLOW_BADGE[s.flow] || FLOW_BADGE.text_only;
                  return (
                    <tr key={s.shotId} className="hover:bg-[#FAF9F6]">
                      <td className="px-3 py-2 font-mono font-semibold text-[#161614]">
                        Sc{s.sceneNumber} Sh{s.shotNumber}
                      </td>
                      <td className="px-3 py-2 text-[#5E5C55]">{s.shotType}</td>
                      <td className="px-3 py-2 font-mono">{s.durationSec}s</td>
                      <td className="px-3 py-2 font-mono text-[#5E5C55]">
                        {s.keyframesReady} KF / {s.refPlatesReady} ref
                      </td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                          {b.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#5E5C55]">
                        {s.segments.map((x) => `${x}s`).join(" + ")}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#161614]">
                        {s.credits} {s.ledger} (${s.usd.toFixed(2)})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
