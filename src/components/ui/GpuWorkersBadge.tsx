"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Cpu, Download, ExternalLink, Pause, Play, Plus, Radar, RefreshCw, Trash2, Wifi, WifiOff } from "lucide-react";

interface GpuModelEntry {
  id: string;
  name: string;
  kind: "video" | "image";
  vramGb: number;
  sizeGb: number;
  tier: string;
  downloaded: boolean;
  downloading: boolean;
  active: boolean;
}

interface GpuWorker {
  id: string;
  name: string;
  url: string;
  gpuName?: string;
  vramTotalMb?: number;
  vramUsedMb?: number;
  tempC?: number;
  gpuUtilPct?: number;
  paused?: boolean;
  busy?: boolean;
  activeJob?: string | null;
  jobsCompleted?: number;
  avgRenderSec?: number;
  videoModel?: string;
  imageModel?: string;
  models?: GpuModelEntry[];
  online?: boolean;
  latencyMs?: number;
}

interface WorkersResponse {
  studioLanUrl: string;
  localNode: { name: string; gpuName: string; online: boolean };
  workers: GpuWorker[];
}

export function GpuWorkersBadge() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<WorkersResponse | null>(null);
  const [newUrl, setNewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/workers", { cache: "no-store" });
      if (res.ok) setData((await res.json()) as WorkersResponse);
    } catch {
      // ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const onlineRemote = (data?.workers || []).filter((w) => w.online);
  const totalOnline = 1 + onlineRemote.length;

  const handleDiscover = async () => {
    setScanning(true);
    setScanNote("Scanning local network for Companion GPUs...");
    try {
      const res = await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discover" }),
      });
      const json = (await res.json()) as { discovered?: number };
      await load();
      setScanNote(
        json.discovered && json.discovered > 0
          ? `Found & connected ${json.discovered} GPU Companion(s) on your LAN!`
          : "No GPU Companions found yet — make sure start_companion.bat is running on Windows."
      );
    } finally {
      setScanning(false);
    }
  };

  const handleAdd = async () => {
    if (!newUrl.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", url: newUrl.trim() }),
      });
      setNewUrl("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (action: "pause" | "resume" | "remove", id: string) => {
    setBusy(true);
    try {
      await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleModelAction = async (
    action: "download_model" | "select_model",
    workerId: string,
    modelId: string,
    kind?: "video" | "image"
  ) => {
    setBusy(true);
    try {
      await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id: workerId, modelId, kind }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen((v) => !v);
          load();
        }}
        className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#CBC7BC]"
        title="Connected GPU Render Nodes (Local Mac + LAN Companion Workers)"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            onlineRemote.length > 0 ? "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]" : "bg-[#C84B31]"
          }`}
        />
        <Cpu className="h-3.5 w-3.5 text-[#5E5C55]" />
        <span>
          {onlineRemote.length > 0 ? `${totalOnline} GPUs Live` : "1 GPU (Local)"}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[380px] rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[#161614]">GPU Render Nodes</div>
              <div className="text-[11px] text-[#6E6B63]">
                Studio LAN URL:{" "}
                <code className="rounded bg-[#F6F5F1] px-1.5 py-0.5 font-mono text-[10px] text-[#161614]">
                  {data?.studioLanUrl || "http://localhost:3100"}
                </code>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                disabled={scanning}
                onClick={handleDiscover}
                className="inline-flex items-center gap-1 rounded-md bg-[#C84B31] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#B23E26] disabled:opacity-50"
                title="Auto-scan your local network for Windows RTX Companion workers"
              >
                <Radar className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`} />
                {scanning ? "Scanning..." : "Scan LAN"}
              </button>
              <button
                onClick={load}
                className="rounded-md border border-[#E5E2DA] p-1.5 text-[#5E5C55] hover:bg-[#F6F5F1]"
                title="Refresh workers"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <Link
                href="/fleet"
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-1 text-[10px] font-semibold text-[#161614] hover:border-[#C84B31] hover:text-[#C84B31]"
                title="Open Visual GPU Fleet Wizard"
              >
                Fleet <ExternalLink className="h-2.5 w-2.5" />
              </Link>
            </div>
          </div>
          {scanNote && (
            <div className="mb-2.5 rounded-md bg-[#F6F5F1] px-2.5 py-1.5 text-[11px] text-[#5E5C55]">
              {scanNote}
            </div>
          )}

          <div className="space-y-2">
            {/* Local Mac Node */}
            <div className="rounded-lg border border-[#E5E2DA] bg-[#F6F5F1] px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#161614]">
                  {data?.localNode.name || "Mac M5 Max (Local)"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <Wifi className="h-3 w-3" /> Primary
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#6E6B63]">
                Apple Silicon MLX · Kokoro-82M · FFmpeg
              </div>
            </div>

            {/* Remote LAN Workers */}
            {(data?.workers || []).map((w) => (
              <div
                key={w.id}
                className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate text-xs font-semibold text-[#161614]">{w.name}</div>
                  {w.online ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      <Wifi className="h-3 w-3" />
                      {w.busy ? "Rendering" : w.paused ? "Paused" : `Connected · ${w.latencyMs ?? 0}ms`}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-500">
                      <WifiOff className="h-3 w-3" /> Offline
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[#6E6B63]">
                  {w.gpuName || "NVIDIA CUDA GPU"}
                  {w.vramTotalMb ? ` · ${(w.vramUsedMb! / 1024).toFixed(1)}/${(w.vramTotalMb / 1024).toFixed(0)} GB VRAM` : ""}
                  {w.tempC ? ` · ${w.tempC}°C` : ""}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#8A867C]">
                  <span className="truncate font-mono">{w.url}</span>
                  <div className="flex items-center gap-1">
                    {w.online && (
                      <button
                        disabled={busy}
                        onClick={() => handleAction(w.paused ? "resume" : "pause", w.id)}
                        className="rounded border border-[#E5E2DA] px-1.5 py-0.5 text-[#161614] hover:bg-[#F6F5F1]"
                        title={w.paused ? "Resume GPU" : "Pause GPU"}
                      >
                        {w.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                      </button>
                    )}
                    <button
                      disabled={busy}
                      onClick={() => handleAction("remove", w.id)}
                      className="rounded border border-[#E5E2DA] px-1.5 py-0.5 text-[#9E2A1C] hover:bg-[#FDF2F0]"
                      title="Remove worker"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                {w.online && w.models && w.models.length > 0 && (
                  <div className="mt-2.5 border-t border-[#F0EEE8] pt-2">
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6E6B63]">
                      RTX 3090 Models (Download &amp; Select)
                    </div>
                    <div className="max-h-[175px] space-y-1 overflow-y-auto pr-0.5">
                      {w.models.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-1.5 rounded border border-[#EFECE4] bg-[#FAF9F6] px-2 py-1 text-[10.5px]"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#161614]">{m.name}</div>
                            <div className="text-[9.5px] text-[#8A867C]">
                              {m.kind.toUpperCase()} · {m.vramGb}GB VRAM · {m.tier}
                            </div>
                          </div>
                          {m.active ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700">
                              <Check className="h-2.5 w-2.5" /> Active
                            </span>
                          ) : m.downloading ? (
                            <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-700">
                              Downloading...
                            </span>
                          ) : m.downloaded ? (
                            <button
                              disabled={busy}
                              onClick={() => handleModelAction("select_model", w.id, m.id, m.kind)}
                              className="shrink-0 rounded bg-[#161614] px-1.5 py-0.5 text-[9.5px] font-semibold text-white hover:bg-[#2E2E2B]"
                            >
                              Use
                            </button>
                          ) : (
                            <button
                              disabled={busy}
                              onClick={() => handleModelAction("download_model", w.id, m.id)}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-[#D8D4C9] bg-white px-1.5 py-0.5 text-[9.5px] font-semibold text-[#161614] hover:border-[#C84B31] hover:text-[#C84B31]"
                              title={`Download ${m.name} (~${m.sizeGb} GB) to your Windows RTX 3090`}
                            >
                              <Download className="h-2.5 w-2.5" /> Get
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {(data?.workers || []).length === 0 && (
              <div className="rounded-lg border border-dashed border-[#D8D4C9] px-3 py-3 text-[11px] text-[#6E6B63]">
                No Windows Companion GPU connected yet. Run{" "}
                <code className="rounded bg-[#F6F5F1] px-1 py-0.5 font-mono text-[10px]">
                  companion-gpu-worker/start_companion.bat
                </code>{" "}
                on your RTX 3090 PC — it auto-registers here, or paste its LAN IP below.
              </div>
            )}
          </div>

          <div className="mt-3 flex gap-1.5">
            <input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              placeholder="http://192.168.1.42:8787"
              className="flex-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
            />
            <button
              disabled={busy || !newUrl.trim()}
              onClick={handleAdd}
              className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E2E2B] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
