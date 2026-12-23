import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const dynamic = "force-dynamic";

const DATA_DIR = path.join(process.cwd(), "data");
const WORKERS_FILE = path.join(DATA_DIR, "gpu_workers.json");

export interface GpuModelEntry {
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

export interface GpuWorkerRecord {
  id: string;
  name: string;
  url: string;
  gpuName?: string;
  vramTotalMb?: number;
  vramUsedMb?: number;
  vramFreeMb?: number;
  tempC?: number;
  gpuUtilPct?: number;
  cudaAvailable?: boolean;
  paused?: boolean;
  busy?: boolean;
  activeJob?: string | null;
  jobsCompleted?: number;
  avgRenderSec?: number;
  videoModel?: string;
  imageModel?: string;
  models?: GpuModelEntry[];
  lastSeenAt: string;
  online?: boolean;
  latencyMs?: number;
}

function getLocalLanIp(): string {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info.family === "IPv4" && !info.internal) {
        return info.address;
      }
    }
  }
  return "127.0.0.1";
}

/** Other computers that are online. One computer can be saved several times: under old addresses, or as this one. */
function countOtherGpus(workers: GpuWorkerRecord[]): number {
  const own = new Set(["localhost", "127.0.0.1"]);
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) own.add(i.address);
  const hostOf = (w: GpuWorkerRecord) => {
    try {
      return new URL(w.url).hostname;
    } catch {
      return w.url;
    }
  };
  const online = workers.filter((w) => w.online);
  const ownNames = new Set(online.filter((w) => own.has(hostOf(w))).map((w) => w.name));
  return new Set(online.filter((w) => !own.has(hostOf(w)) && !ownNames.has(w.name)).map((w) => w.name)).size;
}

function readWorkers(): GpuWorkerRecord[] {
  try {
    if (!fs.existsSync(WORKERS_FILE)) return [];
    const raw = JSON.parse(fs.readFileSync(WORKERS_FILE, "utf-8"));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeWorkers(workers: GpuWorkerRecord[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(WORKERS_FILE, JSON.stringify(workers, null, 2), "utf-8");
}

async function probeWorker(url: string): Promise<{ ok: boolean; latencyMs: number; data?: Record<string, unknown> }> {
  const clean = url.trim().replace(/\/+$/, "");
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2200);
  try {
    const res = await fetch(`${clean}/health`, { signal: ctrl.signal, cache: "no-store" });
    const latencyMs = Date.now() - t0;
    if (!res.ok) return { ok: false, latencyMs };
    const data = (await res.json()) as Record<string, unknown>;
    return { ok: true, latencyMs, data };
  } catch {
    return { ok: false, latencyMs: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverWorkersOnLan(studioLanUrl: string): Promise<GpuWorkerRecord[]> {
  const lanIp = getLocalLanIp();
  const parts = lanIp.split(".");
  if (parts.length !== 4) return [];
  const prefix = parts.slice(0, 3).join(".");
  const found: GpuWorkerRecord[] = [];

  const probeUrl = async (url: string, idSuffix: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 700);
    try {
      const t0 = Date.now();
      const res = await fetch(`${url}/health`, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as Record<string, unknown>;
      if (!d || d.ok !== true) return;
      const latencyMs = Date.now() - t0;
      fetch(`${url}/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studioUrl: studioLanUrl }),
      }).catch(() => null);
      found.push({
        id: `gpu_${idSuffix}`,
        name: String(d.workerName || `GPU Worker (${idSuffix})`),
        url,
        gpuName: String(d.gpuName || "NVIDIA CUDA GPU"),
        vramTotalMb: Number(d.vramTotalMb ?? 0),
        vramUsedMb: Number(d.vramUsedMb ?? 0),
        vramFreeMb: Number(d.vramFreeMb ?? 0),
        tempC: Number(d.tempC ?? 0),
        gpuUtilPct: Number(d.gpuUtilPct ?? 0),
        cudaAvailable: Boolean(d.cudaAvailable),
        paused: Boolean(d.paused),
        busy: Boolean(d.busy),
        activeJob: (d.activeJob as string | null) ?? null,
        jobsCompleted: Number(d.jobsCompleted ?? 0),
        avgRenderSec: Number(d.avgRenderSec ?? 0),
        videoModel: typeof d.videoModel === "string" ? d.videoModel : undefined,
        imageModel: typeof d.imageModel === "string" ? d.imageModel : undefined,
        models: Array.isArray(d.models) ? (d.models as GpuModelEntry[]) : undefined,
        lastSeenAt: new Date().toISOString(),
        online: true,
        latencyMs,
      });
    } catch {
      // host unreachable
    } finally {
      clearTimeout(timer);
    }
  };

  // Probe local Mac Companion immediately on port 8789, then scan LAN /24 on both 8789 & 8787
  await Promise.all([
    probeUrl("http://127.0.0.1:8789", "local_mac_8789"),
    probeUrl(`http://${lanIp}:8789`, `${lanIp.replace(/\./g, "_")}_8789`),
  ]);

  const probeHost = async (hostNum: number) => {
    await Promise.all([
      probeUrl(`http://${prefix}.${hostNum}:8789`, `${prefix.replace(/\./g, "_")}_${hostNum}_8789`),
      probeUrl(`http://${prefix}.${hostNum}:8787`, `${prefix.replace(/\./g, "_")}_${hostNum}_8787`),
    ]);
  };

  // Scan 254 IPs in 4 parallel waves of 64 (~1.5s total)
  for (let start = 1; start <= 254; start += 64) {
    const batch: Promise<void>[] = [];
    for (let h = start; h < Math.min(255, start + 64); h++) {
      batch.push(probeHost(h));
    }
    await Promise.all(batch);
  }
  return found;
}

export async function GET() {
  const saved = readWorkers();
  const probed = await Promise.all(
    saved.map(async (w) => {
      const p = await probeWorker(w.url);
      if (p.ok && p.data) {
        return {
          ...w,
          name: String(p.data.workerName || w.name),
          gpuName: String(p.data.gpuName || w.gpuName || "NVIDIA CUDA GPU"),
          vramTotalMb: Number(p.data.vramTotalMb ?? w.vramTotalMb ?? 0),
          vramUsedMb: Number(p.data.vramUsedMb ?? w.vramUsedMb ?? 0),
          vramFreeMb: Number(p.data.vramFreeMb ?? w.vramFreeMb ?? 0),
          tempC: Number(p.data.tempC ?? w.tempC ?? 0),
          gpuUtilPct: Number(p.data.gpuUtilPct ?? w.gpuUtilPct ?? 0),
          cudaAvailable: Boolean(p.data.cudaAvailable ?? w.cudaAvailable),
          paused: Boolean(p.data.paused),
          busy: Boolean(p.data.busy),
          activeJob: (p.data.activeJob as string | null) ?? null,
          jobsCompleted: Number(p.data.jobsCompleted ?? w.jobsCompleted ?? 0),
          avgRenderSec: Number(p.data.avgRenderSec ?? w.avgRenderSec ?? 0),
          videoModel: typeof p.data.videoModel === "string" ? p.data.videoModel : w.videoModel,
          imageModel: typeof p.data.imageModel === "string" ? p.data.imageModel : w.imageModel,
          models: Array.isArray(p.data.models) ? (p.data.models as GpuModelEntry[]) : w.models,
          lastSeenAt: new Date().toISOString(),
          online: true,
          latencyMs: p.latencyMs,
        };
      }
      return { ...w, online: false, busy: false, latencyMs: p.latencyMs };
    })
  );
  writeWorkers(probed);

  const lanIp = getLocalLanIp();
  return NextResponse.json({
    studioLanUrl: `http://${lanIp}:3100`,
    localNode: {
      name: "Mac M5 Max (Local)",
      gpuName: "Apple Silicon Unified GPU (MLX)",
      online: true,
    },
    otherGpus: countOtherGpus(probed),
    workers: probed,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "heartbeat" | "add" | "remove" | "pause" | "resume" | "discover" | "download_model" | "select_model";
      url?: string;
      name?: string;
      id?: string;
      kind?: "video" | "image";
      modelId?: string;
      worker?: Record<string, unknown>;
    };
    const action = body.action || "add";
    const workers = readWorkers();

    if (action === "discover") {
      const studioLanUrl = `http://${getLocalLanIp()}:3100`;
      const found = await discoverWorkersOnLan(studioLanUrl);
      for (const rec of found) {
        const idx = workers.findIndex((x) => x.url === rec.url);
        if (idx >= 0) workers[idx] = { ...workers[idx], ...rec, id: workers[idx].id };
        else workers.push(rec);
      }
      writeWorkers(workers);
      return NextResponse.json({ ok: true, discovered: found.length, workers });
    }

    if (action === "heartbeat" && body.worker) {
      const w = body.worker;
      const url = String(w.workerUrl || "").trim().replace(/\/+$/, "");
      if (!url) return NextResponse.json({ error: "Missing workerUrl" }, { status: 400 });
      const idx = workers.findIndex((x) => x.url === url);
      const rec: GpuWorkerRecord = {
        id: idx >= 0 ? workers[idx].id : `gpu_${Date.now().toString(36)}`,
        name: String(w.workerName || "Windows RTX 3090"),
        url,
        gpuName: String(w.gpuName || "NVIDIA CUDA GPU"),
        vramTotalMb: Number(w.vramTotalMb ?? 0),
        vramUsedMb: Number(w.vramUsedMb ?? 0),
        vramFreeMb: Number(w.vramFreeMb ?? 0),
        tempC: Number(w.tempC ?? 0),
        gpuUtilPct: Number(w.gpuUtilPct ?? 0),
        cudaAvailable: Boolean(w.cudaAvailable),
        paused: Boolean(w.paused),
        busy: Boolean(w.busy),
        activeJob: (w.activeJob as string | null) ?? null,
        jobsCompleted: Number(w.jobsCompleted ?? 0),
        avgRenderSec: Number(w.avgRenderSec ?? 0),
        lastSeenAt: new Date().toISOString(),
        online: true,
      };
      if (idx >= 0) workers[idx] = rec;
      else workers.push(rec);
      writeWorkers(workers);
      return NextResponse.json({ ok: true, worker: rec });
    }

    if (action === "add") {
      const rawUrl = String(body.url || "").trim().replace(/\/+$/, "");
      if (!rawUrl) return NextResponse.json({ error: "Enter a worker URL (e.g. http://192.168.1.42:8787)" }, { status: 400 });
      const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`;
      const p = await probeWorker(url);
      const idx = workers.findIndex((x) => x.url === url);
      const rec: GpuWorkerRecord = {
        id: idx >= 0 ? workers[idx].id : `gpu_${Date.now().toString(36)}`,
        name: String(p.data?.workerName || body.name || "Windows RTX 3090"),
        url,
        gpuName: String(p.data?.gpuName || "NVIDIA RTX 3090 (offline)"),
        vramTotalMb: Number(p.data?.vramTotalMb ?? 0),
        vramUsedMb: Number(p.data?.vramUsedMb ?? 0),
        vramFreeMb: Number(p.data?.vramFreeMb ?? 0),
        tempC: Number(p.data?.tempC ?? 0),
        gpuUtilPct: Number(p.data?.gpuUtilPct ?? 0),
        cudaAvailable: Boolean(p.data?.cudaAvailable),
        paused: Boolean(p.data?.paused),
        busy: Boolean(p.data?.busy),
        activeJob: (p.data?.activeJob as string | null) ?? null,
        jobsCompleted: Number(p.data?.jobsCompleted ?? 0),
        avgRenderSec: Number(p.data?.avgRenderSec ?? 0),
        lastSeenAt: new Date().toISOString(),
        online: p.ok,
        latencyMs: p.latencyMs,
      };
      if (idx >= 0) workers[idx] = rec;
      else workers.push(rec);
      writeWorkers(workers);
      return NextResponse.json({ ok: true, worker: rec });
    }

    if (action === "remove") {
      const filtered = workers.filter((w) => w.id !== body.id && w.url !== body.url);
      writeWorkers(filtered);
      return NextResponse.json({ ok: true });
    }

    if (action === "pause" || action === "resume") {
      const target = workers.find((w) => w.id === body.id || w.url === body.url);
      if (!target) return NextResponse.json({ error: "Worker not found" }, { status: 404 });
      await fetch(`${target.url}/${action}`, { method: "POST" }).catch(() => null);
      return NextResponse.json({ ok: true });
    }

    if (action === "download_model") {
      const target = workers.find((w) => w.id === body.id || w.url === body.url);
      if (!target || !body.modelId) return NextResponse.json({ error: "Worker or modelId missing" }, { status: 400 });
      const res = await fetch(`${target.url}/models/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId: body.modelId }),
      });
      return NextResponse.json(await res.json());
    }

    if (action === "select_model") {
      const target = workers.find((w) => w.id === body.id || w.url === body.url);
      if (!target || !body.modelId || !body.kind) {
        return NextResponse.json({ error: "Worker, kind, or modelId missing" }, { status: 400 });
      }
      const res = await fetch(`${target.url}/models/select`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: body.kind, modelId: body.modelId }),
      });
      return NextResponse.json(await res.json());
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
