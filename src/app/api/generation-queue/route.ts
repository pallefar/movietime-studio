import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT, PROJECTS_ROOT, mediaUrl } from "@/lib/paths";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export interface QueueItemDto {
  id: string;
  title: string;
  status: "running" | "queued" | "failed";
  kind: string;
  workerName: string;
  targetBackend: string;
  priority: number;
  progressPct: number;
  stepLabel: string;
  prompt: string;
  error?: string | null;
  previewUrl?: string | null;
  source: "local_worker" | "cloud_queue" | "help_coach";
  canCancel: boolean;
  canRetry: boolean;
  canBoost: boolean;
  createdAt?: string;
}

export interface GeneratedAssetDto {
  id: string;
  title: string;
  kind: "video" | "image" | "audio";
  category: string;
  url: string;
  relPath: string;
  sizeBytes: number;
  mtimeMs: number;
  createdAt: string;
  fromCloud?: boolean;
}

interface CloudQueuePayload {
  queueStats?: Record<string, number>;
  workers?: Array<Record<string, unknown>>;
  jobs?: Array<Record<string, unknown>>;
  mediaCount?: number;
  recentMedia?: Array<Record<string, unknown>>;
}

let cloudCache: { fetchedAt: number; payload: CloudQueuePayload | null } = {
  fetchedAt: 0,
  payload: null,
};

function readCloudCreds(): { url: string; token: string } | null {
  try {
    const secPath = path.resolve(process.cwd(), "companion-gpu-worker", "companion_secrets.json");
    if (!fs.existsSync(secPath)) return null;
    const raw = JSON.parse(fs.readFileSync(secPath, "utf-8")) as {
      worker_token?: string;
      cloud_url?: string;
    };
    if (!raw.worker_token) return null;
    return {
      url: (raw.cloud_url || "https://studio.chroniclesofarda.com").replace(/\/+$/, ""),
      token: raw.worker_token,
    };
  } catch {
    return null;
  }
}

async function fetchCloudQueue(forceFresh = false): Promise<CloudQueuePayload | null> {
  const now = Date.now();
  if (!forceFresh && cloudCache.payload && now - cloudCache.fetchedAt < 4000) {
    return cloudCache.payload;
  }
  const creds = readCloudCreds();
  if (!creds) return null;
  try {
    const res = await fetch(`${creds.url}/api/generation-queue`, {
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "User-Agent": "MovieTime-Local-QueueSync/1.0",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return cloudCache.payload;
    const data = (await res.json()) as CloudQueuePayload & { ok?: boolean };
    if (data && data.ok) {
      cloudCache = { fetchedAt: now, payload: data };
      return data;
    }
  } catch {
    // Graceful offline fallback
  }
  return cloudCache.payload;
}

function parseStepPct(labelText: string, activeRender?: Record<string, unknown> | null): number {
  if (activeRender && typeof activeRender.pct === "number" && activeRender.pct > 0) {
    return Math.max(4, Math.min(99, Math.round(activeRender.pct)));
  }
  if (
    activeRender &&
    typeof activeRender.totalSteps === "number" &&
    activeRender.totalSteps > 0 &&
    typeof activeRender.step === "number"
  ) {
    return Math.max(4, Math.min(99, Math.round((activeRender.step / activeRender.totalSteps) * 100)));
  }
  const pctMatch = labelText.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    return Math.max(4, Math.min(99, Math.round(Number(pctMatch[1]))));
  }
  const stepMatch = labelText.match(/\b(\d+)\s*\/\s*(\d+)\b/);
  if (stepMatch) {
    const num = Number(stepMatch[1]);
    const den = Number(stepMatch[2]);
    if (den > 0 && den <= 500 && num <= den) {
      return Math.max(8, Math.min(96, Math.round(((num - 0.35) / den) * 100)));
    }
  }
  return 45;
}

async function probeLiveLocalWorkers(): Promise<Array<Record<string, unknown>>> {
  const workersFile = path.join(DATA_ROOT, "gpu_workers.json");
  let saved: Array<Record<string, unknown>> = [];
  try {
    if (fs.existsSync(workersFile)) {
      const parsed = JSON.parse(fs.readFileSync(workersFile, "utf-8"));
      if (Array.isArray(parsed)) saved = parsed;
    }
  } catch {
    saved = [];
  }

  // Deduplicate by URL and always probe localhost:8789 Companion first
  const byUrl = new Map<string, Record<string, unknown>>();
  byUrl.set("http://127.0.0.1:8789", {
    id: "local_mac_8789",
    name: "Local Companion (:8789)",
    url: "http://127.0.0.1:8789",
    online: false,
    busy: false,
  });
  for (const w of saved) {
    const u = String(w.url || "").trim().replace(/\/+$/, "");
    if (!u) continue;
    if (!byUrl.has(u) || (w.online || w.busy)) {
      byUrl.set(u, w);
    }
  }

  // Limit active probes to the first 6 known URLs so GET returns in <1s
  const targets = Array.from(byUrl.entries()).slice(0, 6);
  const probed = await Promise.all(
    targets.map(async ([url, prev]) => {
      const looksLocal = url.includes("127.0.0.1") || prev.online || prev.busy;
      if (!looksLocal) return prev;
      try {
        const res = await fetch(`${url}/health`, {
          cache: "no-store",
          signal: AbortSignal.timeout(900),
        });
        if (!res.ok) return { ...prev, online: false, busy: false };
        const h = (await res.json()) as Record<string, unknown>;
        return {
          ...prev,
          name: String(h.workerName || prev.name || "GPU Worker"),
          gpuName: String(h.gpuName || prev.gpuName || "GPU"),
          online: true,
          busy: Boolean(h.busy),
          paused: Boolean(h.paused),
          activeJob: (h.activeJob as string | null) ?? null,
          activeRender: h.activeRender || prev.activeRender || null,
          vramTotalMb: Number(h.vramTotalMb ?? prev.vramTotalMb ?? 0),
          vramUsedMb: Number(h.vramUsedMb ?? prev.vramUsedMb ?? 0),
          jobsCompleted: Number(h.jobsCompleted ?? prev.jobsCompleted ?? 0),
        };
      } catch {
        return url === "http://127.0.0.1:8789"
          ? { ...prev, online: false, busy: false }
          : prev;
      }
    })
  );
  return probed.filter((w) => w.url !== "http://127.0.0.1:8789" || w.online);
}

function resolveDefaultProjectId(requested?: string | null): string {
  const clean = (requested || "").trim();
  if (clean && fs.existsSync(path.join(PROJECTS_ROOT, clean))) return clean;
  try {
    const dirs = fs
      .readdirSync(PROJECTS_ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    if (dirs.includes("5c5af5a5-878c-466f-b648-4421502771f7")) {
      return "5c5af5a5-878c-466f-b648-4421502771f7";
    }
    return dirs[0] || "5c5af5a5-878c-466f-b648-4421502771f7";
  } catch {
    return "5c5af5a5-878c-466f-b648-4421502771f7";
  }
}

const FOLDER_CATEGORIES: Array<{ folder: string; category: string }> = [
  { folder: "videos", category: "Series Videos" },
  { folder: "cinema_studio", category: "Cinema Studio" },
  { folder: "music_videos", category: "Music Videos" },
  { folder: "motion_guides", category: "C++ & ComfyUI" },
  { folder: "reverse_engineered", category: "Viral Trends" },
  { folder: "keyframes", category: "Storyboard Keyframes" },
  { folder: "plates", category: "Visual Plates" },
  { folder: "characters", category: "Cast & Portraits" },
  { folder: "thumbnails", category: "Thumbnails" },
];

function classifyExt(filename: string): "video" | "image" | "audio" | null {
  const ext = path.extname(filename).toLowerCase();
  if ([".mp4", ".webm", ".mov", ".m4v"].includes(ext)) return "video";
  if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) return "image";
  if ([".mp3", ".wav", ".m4a"].includes(ext)) return "audio";
  return null;
}

function humanizeFilename(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function scanLocalGeneratedAssets(projectId: string): {
  assets: GeneratedAssetDto[];
  totalCount: number;
  videosCount: number;
  imagesCount: number;
  seenRelPaths: Set<string>;
} {
  const projDir = path.join(PROJECTS_ROOT, projectId);
  const collected: GeneratedAssetDto[] = [];
  const seenRelPaths = new Set<string>();
  let videosCount = 0;
  let imagesCount = 0;

  for (const { folder, category } of FOLDER_CATEGORIES) {
    const dir = path.join(projDir, folder);
    if (!fs.existsSync(dir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const file of entries) {
      if (file.startsWith(".")) continue;
      const kind = classifyExt(file);
      if (!kind) continue;
      const abs = path.join(dir, file);
      let st: fs.Stats;
      try {
        st = fs.statSync(abs);
      } catch {
        continue;
      }
      if (!st.isFile() || st.size === 0) continue;
      if (kind === "video") videosCount += 1;
      if (kind === "image") imagesCount += 1;
      const relPath = `projects/${projectId}/${folder}/${file}`;
      seenRelPaths.add(relPath);
      collected.push({
        id: relPath,
        title: humanizeFilename(file),
        kind,
        category,
        url: mediaUrl(relPath) || `/api/media/${relPath}`,
        relPath,
        sizeBytes: st.size,
        mtimeMs: st.mtimeMs,
        createdAt: new Date(st.mtimeMs).toISOString(),
      });
    }
  }

  collected.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return {
    assets: collected,
    totalCount: collected.length,
    videosCount,
    imagesCount,
    seenRelPaths,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = resolveDefaultProjectId(searchParams.get("projectId"));
  const forceFresh = searchParams.get("fresh") === "1";

  const [localWorkers, cloudData] = await Promise.all([
    probeLiveLocalWorkers(),
    fetchCloudQueue(forceFresh),
  ]);

  const localScan = scanLocalGeneratedAssets(projectId);
  const allAssets = localScan.assets.slice();
  let cloudMediaExtra = 0;

  for (const rm of cloudData?.recentMedia || []) {
    const r2Key = String(rm.r2_key || "").trim();
    if (!r2Key || localScan.seenRelPaths.has(r2Key)) continue;
    const ct = String(rm.content_type || "");
    const kind: "video" | "image" | "audio" = ct.startsWith("video/")
      ? "video"
      : ct.startsWith("audio/")
      ? "audio"
      : "image";
    const createdStr = String(rm.created_at || new Date().toISOString());
    const mtimeMs = Date.parse(createdStr) || 0;
    cloudMediaExtra += 1;
    allAssets.push({
      id: `r2:${r2Key}`,
      title: String(rm.title || humanizeFilename(r2Key.split("/").pop() || "Cloud Asset")),
      kind,
      category: r2Key.includes("/shorts/") ? "Viral Shorts (Cloud)" : "Cloud R2 Vault",
      url: mediaUrl(r2Key) || `/api/media/${r2Key}`,
      relPath: r2Key,
      sizeBytes: Number(rm.size_bytes || 0),
      mtimeMs,
      createdAt: createdStr,
      fromCloud: true,
    });
  }
  allAssets.sort((a, b) => b.mtimeMs - a.mtimeMs);

  // Build "Being Generated" + "Queued" + "Failed" items
  const beingGenerated: QueueItemDto[] = [];
  const coveredJobIds = new Set<string>();
  const coveredWorkerNames = new Set<string>();

  // 1. Live busy GPU workers from Local LAN / :8789 Companion
  for (const w of localWorkers) {
    if (!w.online || (!w.busy && !w.activeJob)) continue;
    const ar = (w.activeRender as Record<string, unknown> | null) || null;
    const label = String((ar && ar.label) || w.activeJob || "Active GPU Render");
    const stepText = String(w.activeJob || label);
    const workerName = String(w.name || "GPU Worker");
    coveredWorkerNames.add(workerName.toLowerCase());
    beingGenerated.push({
      id: String(w.id || workerName),
      title: label,
      status: "running",
      kind: String((ar && ar.jobType) || "render"),
      workerName,
      targetBackend: String(w.gpuName || "Local GPU"),
      priority: 100,
      progressPct: parseStepPct(stepText, ar),
      stepLabel:
        ar && typeof ar.totalSteps === "number" && Number(ar.totalSteps) > 0
          ? `Step ${ar.step ?? 0}/${ar.totalSteps}`
          : stepText,
      prompt: String((ar && ar.phase) || `${w.gpuName || "GPU"} rendering live`),
      previewUrl: typeof ar?.preview === "string" ? ar.preview : null,
      source: "local_worker",
      canCancel: false,
      canRetry: false,
      canBoost: false,
      createdAt: new Date().toISOString(),
    });
  }

  // 2. Cloud worker active slots not already represented by LAN Companion
  for (const cw of cloudData?.workers || []) {
    const busy = Boolean(cw.busy) || Boolean(cw.active_job);
    if (!busy) continue;
    const workerName = String(cw.worker_name || cw.worker_id || "Cloud GPU");
    if (coveredWorkerNames.has(workerName.toLowerCase())) continue;
    coveredWorkerNames.add(workerName.toLowerCase());
    const ar = (cw.activeRender as Record<string, unknown> | null) || null;
    const label = String((ar && ar.label) || cw.active_job || "Active Cloud Worker Render");
    beingGenerated.push({
      id: String(cw.worker_id || workerName),
      title: label,
      status: "running",
      kind: "render",
      workerName,
      targetBackend: String(cw.gpu_name || cw.backend || "GPU"),
      priority: 95,
      progressPct: parseStepPct(String(cw.active_job || label), ar),
      stepLabel: String(cw.active_job || "Generating"),
      prompt: String((ar && ar.phase) || "Rendering via Cloud pull-queue"),
      previewUrl: typeof ar?.preview === "string" ? ar.preview : null,
      source: "cloud_queue",
      canCancel: false,
      canRetry: false,
      canBoost: false,
      createdAt: String(cw.last_seen_at || new Date().toISOString()),
    });
  }

  // 3. Running / Queued / Failed pull-queue jobs from Cloud D1
  for (const j of cloudData?.jobs || []) {
    const st = String(j.status || "");
    if (st !== "claimed" && st !== "running" && st !== "queued" && st !== "failed") continue;
    const jid = String(j.id || "");
    if (coveredJobIds.has(jid)) continue;
    coveredJobIds.add(jid);
    const mappedStatus: "running" | "queued" | "failed" =
      st === "claimed" || st === "running" ? "running" : st === "failed" ? "failed" : "queued";
    const lbl = String(j.label || j.job_type || "Render Job");
    // Avoid duplicating a claimed job already represented by its active worker if label matches
    if (
      mappedStatus === "running" &&
      beingGenerated.some(
        (b) => b.status === "running" && (b.title === lbl || b.title.includes(lbl) || lbl.includes(b.title))
      )
    ) {
      continue;
    }
    beingGenerated.push({
      id: jid,
      title: lbl,
      status: mappedStatus,
      kind: String(j.job_type || "render"),
      workerName: String(j.claimed_by || j.target_backend || "auto"),
      targetBackend: String(j.target_backend || "any"),
      priority: Number(j.priority || 10),
      progressPct: mappedStatus === "running" ? parseStepPct(lbl, null) : 0,
      stepLabel: mappedStatus === "running" ? "Rendering" : mappedStatus === "failed" ? "Failed" : "Queued",
      prompt: String(j.prompt || ""),
      error: j.error ? String(j.error) : null,
      source: "cloud_queue",
      canCancel: mappedStatus === "queued" || mappedStatus === "running",
      canRetry: mappedStatus === "failed",
      canBoost: mappedStatus === "queued",
      createdAt: String(j.created_at || ""),
    });
  }

  // 4. Local Help Coach active runs (if any are running)
  try {
    const hcFile = path.join(PROJECTS_ROOT, projectId, "help_coach_runs.json");
    if (fs.existsSync(hcFile)) {
      const runs = JSON.parse(fs.readFileSync(hcFile, "utf-8"));
      if (Array.isArray(runs)) {
        for (const r of runs) {
          if (r && r.status === "running") {
            beingGenerated.push({
              id: String(r.id || `hc_${Date.now()}`),
              title: String(r.goal || r.title || "Help Coach Pipeline"),
              status: "running",
              kind: "help_coach",
              workerName: "Help Coach Orchestrator",
              targetBackend: String(r.backend || "local"),
              priority: 90,
              progressPct: Number(r.progressPct || 40),
              stepLabel: String(r.currentStep || "Generating"),
              prompt: String(r.goal || ""),
              source: "help_coach",
              canCancel: false,
              canRetry: false,
              canBoost: false,
              createdAt: String(r.updatedAt || r.createdAt || ""),
            });
          }
        }
      }
    }
  } catch {
    // ignore malformed help coach file
  }

  const qs = cloudData?.queueStats || {};
  const runningItems = beingGenerated.filter((x) => x.status === "running");
  const runningCount = Math.max(
    runningItems.length,
    Number(qs.claimed || 0) + Number(qs.running || 0)
  );
  const queuedCount = Math.max(
    beingGenerated.filter((x) => x.status === "queued").length,
    Number(qs.queued || 0)
  );
  const failedCount = Math.max(
    beingGenerated.filter((x) => x.status === "failed").length,
    Number(qs.failed || 0)
  );
  const completedJobsCount = Number(qs.completed || 0);
  const totalGeneratedCount = Math.max(localScan.totalCount + cloudMediaExtra, Number(cloudData?.mediaCount || 0));

  const onlineWorkersCount = localWorkers.filter((w) => Boolean(w.online)).length;
  const totalWorkersCount = Math.max(localWorkers.length, (cloudData?.workers || []).length);

  let headline = `Queue Idle — ${totalGeneratedCount.toLocaleString()} Generated Assets Ready`;
  let progressPct = 100;
  let isGenerating = false;

  if (runningItems.length > 0) {
    isGenerating = true;
    const primary = runningItems[0];
    headline = `${primary.workerName}: ${primary.title}${runningItems.length > 1 ? ` (+${runningItems.length - 1} more)` : ""}`;
    progressPct = primary.progressPct;
  } else if (queuedCount > 0) {
    isGenerating = true;
    const nextQueued = beingGenerated.find((x) => x.status === "queued");
    headline = nextQueued ? `Queued Next: ${nextQueued.title}` : `${queuedCount} Render Jobs Waiting in Queue`;
    const denom = queuedCount + Math.max(1, completedJobsCount);
    progressPct = Math.max(6, Math.min(94, Math.round((completedJobsCount / denom) * 100)));
  }

  const subline = `${runningCount} Running · ${queuedCount} Queued · ${totalGeneratedCount.toLocaleString()} Generated`;

  return NextResponse.json({
    ok: true,
    projectId,
    summary: {
      runningCount,
      queuedCount,
      failedCount,
      completedJobsCount,
      totalGeneratedCount,
      videosCount: localScan.videosCount,
      imagesCount: localScan.imagesCount,
      onlineWorkersCount,
      totalWorkersCount,
      headline,
      subline,
      progressPct,
      isGenerating,
    },
    beingGenerated,
    generatedAssets: allAssets.slice(0, 160),
    workers: localWorkers,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: "cancel" | "retry" | "boost";
      jobId?: string;
    };
    if (!body.jobId || !body.action || !["cancel", "retry", "boost"].includes(body.action)) {
      return NextResponse.json({ ok: false, error: "Invalid action or jobId" }, { status: 400 });
    }
    const creds = readCloudCreds();
    if (!creds) {
      return NextResponse.json({ ok: false, error: "Cloud Studio credentials missing" }, { status: 400 });
    }
    const res = await fetch(`${creds.url}/api/jobs/${encodeURIComponent(body.jobId)}/${body.action}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "User-Agent": "MovieTime-Local-QueueAction/1.0",
      },
      signal: AbortSignal.timeout(4000),
    });
    const out = await res.json().catch(() => ({ ok: res.ok }));
    cloudCache.fetchedAt = 0; // Bust 4s cache immediately
    return NextResponse.json(out, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Queue action failed" },
      { status: 500 }
    );
  }
}
