"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Laptop,
  Monitor,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Zap,
} from "lucide-react";

type FleetWorker = {
  workerId: string;
  workerName: string;
  platform: string;
  backend: string;
  gpuName: string;
  vramTotalMb: number;
  vramUsedMb: number;
  version: string;
  paused: boolean;
  busy: boolean;
  online: boolean;
  activeJob: string | null;
  jobsCompleted: number;
  lastSeenAt: string;
  fleetRole: string;
  effectiveRole: string;
  sleepGuardActive: boolean;
};

type RoutingConfig = {
  preset: string;
  priorityMode: string;
  workloads: Record<string, string>;
  workerRoles: Record<string, string>;
};

type QueueRow = {
  status: string;
  job_type: string;
  target_backend: string;
  priority: number;
  cnt: number;
};

const PRESETS: Array<{
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  priorityMode: string;
  workloads: Record<string, string>;
  workerRoles: Record<string, string>;
}> = [
  {
    id: "dual_gpu_turbo",
    title: "Dual-GPU Turbo Split",
    badge: "Recommended",
    subtitle: "Mac M5 Max renders Part V Z-Image Keyframes + Canon Sync while Windows RTX 3090 runs MiniMax-H3 & LTX Video 24/7.",
    priorityMode: "balanced_dual_gpu",
    workloads: {
      explainerH3: "nvidia_cuda",
      explainerFlux: "nvidia_cuda",
      part5Video: "nvidia_cuda",
      part5Keyframes: "any",
      characterPortraits: "any",
      voiceTts: "apple_mlx_mps",
      canonSync: "apple_mlx_mps",
    },
    workerRoles: {
      windows_desktop_rtx_3090_: "video_specialist",
      mcxv2j4fnpq_apple_silicon_mac_: "image_specialist",
    },
  },
  {
    id: "explainers_sprint",
    title: "Explainers Sprint First",
    badge: "Finish 3×22m Now",
    subtitle: "Prioritize all remaining Explainer MiniMax-H3 clips on RTX 3090, then roll directly into Part V.",
    priorityMode: "explainers_first",
    workloads: {
      explainerH3: "nvidia_cuda",
      explainerFlux: "nvidia_cuda",
      part5Video: "nvidia_cuda",
      part5Keyframes: "any",
      characterPortraits: "any",
      voiceTts: "apple_mlx_mps",
      canonSync: "apple_mlx_mps",
    },
    workerRoles: {
      windows_desktop_rtx_3090_: "video_specialist",
      mcxv2j4fnpq_apple_silicon_mac_: "image_specialist",
    },
  },
  {
    id: "part5_blitz",
    title: "Part V Priority Blitz",
    badge: "181 Shots First",
    subtitle: "Push Part V (Beren & Lúthien) to the front of the queue using both Mac keyframes & RTX 3090 LTX video.",
    priorityMode: "part5_first",
    workloads: {
      explainerH3: "nvidia_cuda",
      explainerFlux: "nvidia_cuda",
      part5Video: "nvidia_cuda",
      part5Keyframes: "any",
      characterPortraits: "any",
      voiceTts: "apple_mlx_mps",
      canonSync: "apple_mlx_mps",
    },
    workerRoles: {
      windows_desktop_rtx_3090_: "video_specialist",
      mcxv2j4fnpq_apple_silicon_mac_: "image_specialist",
    },
  },
  {
    id: "rtx_solo",
    title: "RTX 3090 Solo Powerhouse",
    badge: "Quiet Mac",
    subtitle: "Route all image & video rendering to Windows RTX 3090 while keeping your MacBook silent in Sync-Only mode.",
    priorityMode: "explainers_first",
    workloads: {
      explainerH3: "nvidia_cuda",
      explainerFlux: "nvidia_cuda",
      part5Video: "nvidia_cuda",
      part5Keyframes: "nvidia_cuda",
      characterPortraits: "nvidia_cuda",
      voiceTts: "apple_mlx_mps",
      canonSync: "apple_mlx_mps",
    },
    workerRoles: {
      windows_desktop_rtx_3090_: "all",
      mcxv2j4fnpq_apple_silicon_mac_: "sync_only",
    },
  },
];

const WORKLOAD_ROWS = [
  { key: "explainerH3", label: "Explainer Hero Video (MiniMax-H3 Q4_K)", tag: "CUDA 24GB", heavyCuda: true },
  { key: "explainerFlux", label: "Explainer Plates (FLUX.1-dev 1280×720)", tag: "CUDA 24GB", heavyCuda: true },
  { key: "part5Video", label: "Part V Anti-Morphing Video (LTX 896×512)", tag: "CUDA 24GB", heavyCuda: true },
  { key: "part5Keyframes", label: "Part V Beat Keyframes (Z-Image-Turbo)", tag: "Dual-GPU Ready", heavyCuda: false },
  { key: "characterPortraits", label: "Cast & Character Portraits", tag: "Dual-GPU Ready", heavyCuda: false },
  { key: "voiceTts", label: "Kokoro Narration TTS & Audio Assembly", tag: "CPU / Apple", heavyCuda: false },
  { key: "canonSync", label: "Locked Canon DB & dlg_*.wav Auto-Sync", tag: "Studio Host", heavyCuda: false },
];

export default function FleetWizardPage() {
  const [config, setConfig] = useState<RoutingConfig>({
    preset: "dual_gpu_turbo",
    priorityMode: "explainers_first",
    workloads: PRESETS[0].workloads,
    workerRoles: PRESETS[0].workerRoles,
  });
  const [workers, setWorkers] = useState<FleetWorker[]>([]);
  const [breakdown, setBreakdown] = useState<QueueRow[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/fleet/routing", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok) {
        if (data.config) setConfig(data.config);
        setWorkers(data.workers || []);
        setBreakdown(data.queueBreakdown || []);
        setUpdatedAt(data.updatedAt || null);
      } else {
        setBanner({ ok: false, text: data?.error || "Could not load Fleet Routing from Cloud Studio." });
      }
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : "Network error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const choosePreset = (p: (typeof PRESETS)[number]) => {
    setConfig((prev) => ({
      preset: p.id,
      priorityMode: p.priorityMode,
      workloads: { ...p.workloads },
      workerRoles: { ...prev.workerRoles, ...p.workerRoles },
    }));
    setBanner({ ok: true, text: `Preset "${p.title}" staged — click "Apply Routing Live" to push to Cloud Studio & all Companions.` });
  };

  const applyLive = async () => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/fleet/routing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (data?.ok) {
        const a = data.applied || {};
        const totalJobs =
          (a.part5KeyframesUpdated || 0) +
          (a.part5VideosUpdated || 0) +
          (a.explainerFluxUpdated || 0) +
          (a.explainerH3Updated || 0);
        setBanner({
          ok: true,
          text: `Live Applied! Rebalanced ${totalJobs} queued jobs in Cloudflare D1 & pushed roles to ${a.roleCommandsSent || 0} computer(s).`,
        });
        await load();
      } else {
        setBanner({ ok: false, text: data?.error || "Failed to apply routing." });
      }
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : "Save failed" });
    } finally {
      setSaving(false);
    }
  };

  const queuedCount = breakdown.filter((r) => r.status === "queued").reduce((a, r) => a + Number(r.cnt || 0), 0);
  const completedCount = breakdown.filter((r) => r.status === "completed").reduce((a, r) => a + Number(r.cnt || 0), 0);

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
                <Zap className="h-4 w-4" /> Visual Fleet Assignment Wizard
              </h1>
              <p className="text-xs text-[#9AA2B6]">
                Synced live with Cloud Studio D1 · {completedCount} completed · {queuedCount} queued
                {updatedAt ? ` · Saved ${updatedAt} UTC` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="https://studio.chroniclesofarda.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
            >
              Cloud Studio <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:border-[#E2BE78]/50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={applyLive}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E2BE78] px-4 py-2 text-xs font-bold text-[#0B0C10] shadow-lg shadow-amber-500/15 hover:bg-[#F3D598] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {saving ? "Applying Live..." : "Apply Routing Live"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {banner && (
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
              banner.ok
                ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                : "border-red-500/40 bg-red-950/40 text-red-200"
            }`}
          >
            {banner.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />}
            <span>{banner.text}</span>
          </div>
        )}

        {/* STEP 1: Presets */}
        <section className="rounded-2xl border border-white/10 bg-[#12151F] p-6">
          <div className="text-xs font-bold uppercase tracking-widest text-[#E2BE78]">Step 1 · Pick a Fleet Strategy Preset</div>
          <p className="mt-1 text-xs text-[#9AA2B6]">
            Choose a 1-click multi-computer blueprint or customize individual workloads and roles below.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PRESETS.map((p) => {
              const active = config.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => choosePreset(p)}
                  className={`rounded-xl border p-4 text-left transition ${
                    active
                      ? "border-[#E2BE78] bg-[#1C1912] shadow-[0_0_0_1px_rgba(226,190,120,0.5)]"
                      : "border-white/10 bg-[#0D1018] hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{p.title}</span>
                    <span className="rounded-full bg-[#E2BE78]/15 px-2 py-0.5 text-[10px] font-bold text-[#E2BE78]">{p.badge}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#9AA2B6]">{p.subtitle}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* STEP 2 & STEP 3 */}
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-white/10 bg-[#12151F] p-6 lg:col-span-7">
            <div className="text-xs font-bold uppercase tracking-widest text-[#E2BE78]">
              Step 2 · Assign Which Computer Runs Each Workload
            </div>
            <p className="mt-1 text-xs text-[#9AA2B6]">
              Heavy 24 GB CUDA video/FLUX models stay safely locked to your Windows RTX 3090 (never downloading heavy weights onto your Mac).
            </p>
            <div className="mt-4 space-y-2.5">
              {WORKLOAD_ROWS.map((row) => {
                const cur = config.workloads[row.key] || "any";
                return (
                  <div
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#0C0E15] px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{row.label}</div>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.heavyCuda ? "bg-amber-500/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {row.tag}
                      </span>
                    </div>
                    <select
                      value={cur}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          preset: "custom",
                          workloads: { ...prev.workloads, [row.key]: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-white/15 bg-[#151926] px-3 py-2 text-xs font-medium text-white"
                    >
                      {row.heavyCuda ? (
                        <option value="nvidia_cuda">Windows RTX 3090 (CUDA 24GB)</option>
                      ) : (
                        <>
                          <option value="any">Auto Dual-GPU (Mac + RTX 3090)</option>
                          <option value="apple_mlx_mps">Apple Silicon Mac (M5 Max MLX)</option>
                          <option value="nvidia_cuda">Windows RTX 3090 (CUDA 24GB)</option>
                        </>
                      )}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-[#12151F] p-6">
              <div className="text-xs font-bold uppercase tracking-widest text-[#E2BE78]">
                Step 3 · Queue Priority &amp; Per-Computer Roles
              </div>
              <div className="mt-4">
                <label className="block text-xs font-semibold text-[#C6CCE0]">Global Queue Priority Order</label>
                <select
                  value={config.priorityMode}
                  onChange={(e) => setConfig((prev) => ({ ...prev, preset: "custom", priorityMode: e.target.value }))}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0C0E15] px-3 py-2.5 text-xs font-medium text-white"
                >
                  <option value="explainers_first">Explainers First (p=28) → Part V Keyframes (p=22) → Part V Video (p=16)</option>
                  <option value="part5_first">Part V First (Keyframes p=32, Video p=28) → Explainers (p=18)</option>
                  <option value="balanced_dual_gpu">Balanced Dual-GPU (Mac Part V Keyframes + RTX 3090 Explainers)</option>
                </select>
              </div>

              <div className="mt-5 space-y-3">
                {workers.map((w) => {
                  const isMac = w.backend === "apple_mlx_mps";
                  const curRole = config.workerRoles[w.workerId] || w.fleetRole || "auto";
                  return (
                    <div key={w.workerId} className="rounded-xl border border-white/10 bg-[#0C0E15] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          {isMac ? <Laptop className="h-4 w-4 text-sky-300" /> : <Monitor className="h-4 w-4 text-[#E2BE78]" />}
                          <div>
                            <div className="text-sm font-bold text-white">{w.workerName}</div>
                            <div className="text-[11px] text-[#9AA2B6]">
                              {w.gpuName || w.backend} · v{w.version} · Done: {w.jobsCompleted}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            w.online ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {w.online ? "● ONLINE" : "○ OFFLINE"}
                        </span>
                      </div>
                      <div className="mt-2 truncate text-[11px] text-[#B8C0D6]">
                        Active: <span className="text-white">{w.activeJob || "Idle"}</span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#9AA2B6]">
                          <Cpu className="h-3 w-3" /> Node Role:
                        </span>
                        <select
                          value={curRole}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              preset: "custom",
                              workerRoles: { ...prev.workerRoles, [w.workerId]: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-white/15 bg-[#151926] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="auto">Auto (Smart Dual-GPU Split)</option>
                          <option value="video_specialist">Video Specialist (MiniMax-H3 / LTX)</option>
                          <option value="image_specialist">Keyframe Specialist (Z-Image)</option>
                          <option value="all">All Jobs</option>
                          <option value="sync_only">Sync Only (Silent)</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
                {!loading && workers.length === 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#0C0E15] p-4 text-xs text-[#9AA2B6]">
                    No GPU Companion nodes registered yet.
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
