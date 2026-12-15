/**
 * Unified RTX 3090 Companion Client (Direct LAN / Localhost OR Cloud Studio Relay)
 *
 * - Direct mode: --worker http://127.0.0.1:8789 or http://192.168.1.206:8789
 * - Cloud Relay mode: --worker cloud  OR  --worker https://studio.chroniclesofarda.com
 *   Uses WORKER_API_TOKEN (Bearer auth) to enqueue nvidia_cuda jobs on studio.chroniclesofarda.com,
 *   wait for the Windows RTX 3090 Companion to claim & render them, and stream outputs back from R2!
 */
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const DEFAULT_CLOUD_URL = "https://studio.chroniclesofarda.com";
const DEFAULT_PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";

export function normalizeWorkerTarget(rawWorker) {
  const s = String(rawWorker || process.env.COMPANION_URL || "http://192.168.1.206:8789").trim().replace(/\/+$/, "");
  if (s.toLowerCase() === "cloud" || s.toLowerCase() === "relay") {
    return (process.env.STUDIO_CLOUD_URL || DEFAULT_CLOUD_URL).replace(/\/+$/, "");
  }
  return s;
}

export function parseWorkerTargets(rawWorkers) {
  const parts = String(rawWorkers || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => normalizeWorkerTarget(s));
  return [...new Set(parts.length ? parts : [normalizeWorkerTarget("")])];
}

function shouldPreferDirectFetch(workerUrl) {
  if (isCloudRelayUrl(workerUrl)) return false;
  const hasProxy = Boolean(process.env.HTTP_PROXY || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.https_proxy);
  if (!hasProxy) return true;
  try {
    const host = new URL(workerUrl).hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
}

export function isCloudRelayUrl(workerUrl) {
  const u = String(workerUrl || "").toLowerCase();
  return u.startsWith("https://") && (u.includes("studio.chroniclesofarda.com") || u.includes(".workers.dev") || process.env.COMPANION_RELAY_MODE === "cloud");
}

function getCloudToken() {
  const tok = (process.env.WORKER_API_TOKEN || "").trim();
  if (!tok) {
    throw new Error(
      "Cloud Relay mode requires WORKER_API_TOKEN in the environment (Bearer token for studio.chroniclesofarda.com)."
    );
  }
  return tok;
}

async function cloudFetchJson(cloudUrl, route, opts = {}) {
  const token = getCloudToken();
  const res = await fetch(`${cloudUrl}${route}`, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text.slice(0, 400) };
  }
  if (!res.ok) {
    throw new Error(`Cloud Studio HTTP ${res.status} on ${route}: ${parsed?.error || text.slice(0, 300)}`);
  }
  return parsed;
}

async function uploadBufferToCloudR2(cloudUrl, key, buf, contentType, title = "", projectId = DEFAULT_PROJECT_ID) {
  const token = getCloudToken();
  const qs = new URLSearchParams({ key, projectId, title: title || key.split("/").pop() || "upload" });
  const res = await fetch(`${cloudUrl}/api/r2/upload?${qs.toString()}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": contentType,
    },
    body: buf,
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Cloud R2 upload HTTP ${res.status} for ${key}: ${t.slice(0, 300)}`);
  }
  return await res.json();
}

async function downloadCloudR2ToFile(cloudUrl, r2Key, outAbsPath) {
  const token = getCloudToken();
  const res = await fetch(`${cloudUrl}/api/r2/object/${r2Key}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Cloud R2 download HTTP ${res.status} for ${r2Key}`);
  }
  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
  if (buf.length < 10_000) {
    throw new Error(`Downloaded R2 object ${r2Key} is too small (${buf.length} bytes)`);
  }
  fs.writeFileSync(outAbsPath, buf);
}

export async function getWorkerDiagnostics(workerUrl) {
  if (!isCloudRelayUrl(workerUrl)) {
    if (shouldPreferDirectFetch(workerUrl)) {
      try {
        const res = await fetch(`${workerUrl}/diagnostics`, { signal: AbortSignal.timeout(10_000) });
        if (res.ok) return await res.json();
      } catch {}
    }
    const { stdout } = await execFileAsync(
      "curl",
      ["--noproxy", "*", "-sS", "--max-time", "10", `${workerUrl}/diagnostics`],
      { maxBuffer: 5 * 1024 * 1024 }
    );
    return JSON.parse(stdout);
  }
  const dash = await cloudFetchJson(workerUrl, "/api/dashboard");
  const cudaWorker = (dash.workers || []).find((w) => w.backend === "nvidia_cuda" || w.cudaAvailable);
  if (!cudaWorker) {
    return { version: "cloud-relay", torchVersion: "remote", cudaAvailable: false, cudaVersion: "none" };
  }
  return {
    version: cudaWorker.version || "cloud-relay",
    torchVersion: "remote-rtx3090",
    cudaAvailable: true,
    cudaVersion: "CUDA",
    workerName: cudaWorker.worker_name || cudaWorker.worker_id,
    lastSeenAt: cudaWorker.last_seen_at,
  };
}

export async function waitForWorkerHealthy(workerUrl, maxWaitSec = 180) {
  const deadline = Date.now() + maxWaitSec * 1000;
  while (Date.now() < deadline) {
    try {
      if (isCloudRelayUrl(workerUrl)) {
        const dash = await cloudFetchJson(workerUrl, "/api/dashboard");
        const w = (dash.workers || []).find((x) => (x.backend === "nvidia_cuda" || x.cudaAvailable) && !x.paused);
        if (w) {
          const busy = Boolean(w.activeRender?.busy);
          if (!busy) return true;
          console.log(`  [WAIT] Cloud RTX 3090 (${w.worker_name || w.worker_id}) busy (${w.activeRender?.label || "rendering"}) — waiting 10s...`);
        } else {
          console.log(`  [WAIT] No active unpaused nvidia_cuda worker visible on ${workerUrl} — waiting 10s...`);
        }
      } else {
        let j = null;
        if (shouldPreferDirectFetch(workerUrl)) {
          try {
            const res = await fetch(`${workerUrl}/health`, { signal: AbortSignal.timeout(5000) });
            if (res.ok) j = await res.json();
          } catch {}
        }
        if (!j) {
          const { stdout } = await execFileAsync(
            "curl",
            ["--noproxy", "*", "-sS", "--max-time", "5", `${workerUrl}/health`],
            { maxBuffer: 5 * 1024 * 1024 }
          );
          j = JSON.parse(stdout);
        }
        if (j && j.ok && !j.busy) return true;
        console.log(`  [WAIT] Worker ${workerUrl} busy=${j?.busy} (${j?.activeJob || "starting"}) — waiting 10s...`);
      }
    } catch (err) {
      console.log(`  [WAIT] Worker ${workerUrl} unreachable (${err.message?.slice(0, 80) || "restarting"}) — waiting 10s...`);
    }
    await new Promise((r) => setTimeout(r, 10000));
  }
  return false;
}

export async function renderRemoteImagesBatch(workerUrl, items, timeoutSec = 900) {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (isCloudRelayUrl(workerUrl)) {
    throw new Error("Batch image endpoint is only for direct LAN/localhost workers");
  }
  const res = await fetch(`${workerUrl}/render/images-batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
    signal: AbortSignal.timeout(timeoutSec * 1000),
  });
  if (!res.ok) {
    const errTxt = (await res.text()).slice(0, 400);
    throw new Error(`HTTP ${res.status} from ${workerUrl}/render/images-batch: ${errTxt}`);
  }
  const data = await res.json();
  return data.results || [];
}

export async function renderRemoteBinary(workerUrl, endpoint, payload, outAbsPath, timeoutSec = 900) {
  if (!isCloudRelayUrl(workerUrl)) {
    const busyRetriesMax = 30;
    let busyCount = 0;
    let transientCount = 0;

    while (true) {
      let errToHandle = null;
      const preferFetch = shouldPreferDirectFetch(workerUrl) && timeoutSec <= 240 && !endpoint.includes("video");
      if (preferFetch) {
        try {
          const res = await fetch(`${workerUrl}${endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutSec * 1000),
          });
          if (!res.ok) {
            const errBody = (await res.text()).slice(0, 500);
            throw new Error(`HTTP ${res.status} from ${workerUrl}${endpoint}: ${errBody}`);
          }
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 10_000) {
            throw new Error(`Empty/tiny response (${buf.length} bytes) from ${workerUrl}${endpoint}`);
          }
          fs.writeFileSync(outAbsPath, buf);
          const hdr = res.headers.get("x-render-seconds");
          return hdr ? Number(hdr) : null;
        } catch (fetchErr) {
          const msg = String(fetchErr?.message || "");
          if (/^HTTP \d+|^Empty\/tiny/.test(msg) || fetchErr?.name === "TimeoutError" || fetchErr?.name === "AbortError") {
            errToHandle = fetchErr;
          }
          // Otherwise fall through to curl --noproxy *
        }
      }

      if (!errToHandle) {
        const payloadFile = `${outAbsPath}.req.json`;
        const hdrFile = `${outAbsPath}.hdr.txt`;
        fs.writeFileSync(payloadFile, JSON.stringify(payload), "utf-8");
        try {
          const { stdout } = await execFileAsync(
            "curl",
            [
              "--noproxy", "*",
              "-sS",
              "--max-time", String(timeoutSec),
              "-D", hdrFile,
              "-o", outAbsPath,
              "-w", "%{http_code}",
              "-X", "POST",
              "-H", "Content-Type: application/json",
              "--data-binary", `@${payloadFile}`,
              `${workerUrl}${endpoint}`,
            ],
            { maxBuffer: 10 * 1024 * 1024 }
          );
          const httpCode = Number(stdout.trim());
          if (httpCode < 200 || httpCode >= 300) {
            const errBody = fs.existsSync(outAbsPath) ? fs.readFileSync(outAbsPath, "utf-8").slice(0, 500) : "";
            if (fs.existsSync(outAbsPath)) fs.unlinkSync(outAbsPath);
            throw new Error(`HTTP ${httpCode} from ${workerUrl}${endpoint}: ${errBody}`);
          }
          if (!fs.existsSync(outAbsPath) || fs.statSync(outAbsPath).size < 10_000) {
            throw new Error(`Empty/tiny response from ${workerUrl}${endpoint}`);
          }
          const hdr = fs.existsSync(hdrFile) ? fs.readFileSync(hdrFile, "utf-8") : "";
          const m = hdr.match(/x-render-seconds:\s*([0-9.]+)/i);
          return m ? Number(m[1]) : null;
        } catch (curlErr) {
          errToHandle = curlErr;
        } finally {
          for (const f of [payloadFile, hdrFile]) {
            try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch {}
          }
        }
      }

      const msg = String(errToHandle?.message || "");
      const isBusy = /^HTTP (429|503)\b/.test(msg);
      if (isBusy && busyCount < busyRetriesMax) {
        busyCount++;
        console.log(`    [Worker Busy ${busyCount}/${busyRetriesMax}] ${workerUrl} busy — waiting 10s...`);
        await new Promise((r) => setTimeout(r, 10_000));
        continue;
      }
      if (!isBusy && transientCount < 2) {
        transientCount++;
        console.log(`    [Render Retry ${transientCount}/2] ${msg.slice(0, 140)} — waiting 5s...`);
        await new Promise((r) => setTimeout(r, 5_000));
        continue;
      }
      throw errToHandle;
    }
  }

  // === CLOUD STUDIO RELAY MODE (HTTPS -> studio.chroniclesofarda.com -> RTX 3090 -> R2 -> Local File) ===
  const isImage = endpoint.toLowerCase().includes("image");
  let inputR2Key = null;
  if (!isImage && payload.keyframeBase64) {
    const buf = Buffer.from(payload.keyframeBase64, "base64");
    const r2InKey = `projects/${DEFAULT_PROJECT_ID}/cloud_inputs/${crypto.randomUUID()}.png`;
    await uploadBufferToCloudR2(workerUrl, r2InKey, buf, "image/png", payload.jobLabel || "keyframe");
    inputR2Key = r2InKey;
  }

  const jobType = isImage ? "image" : inputR2Key ? "video" : "t2v";
  const jobParams = isImage
    ? {
        width: payload.width || 1024,
        height: payload.height || 576,
        steps: payload.steps || 8,
        seed: payload.seed,
        modelOverride: payload.model || undefined,
        autoQa: false,
      }
    : {
        durationSec: payload.durationSec || 4.5,
        width: payload.width || 768,
        height: payload.height || 512,
        fps: payload.fps || 24,
        steps: payload.steps || 8,
        seed: payload.seed,
        model: payload.model || undefined,
        modelOverride: payload.model || undefined,
        guidanceScale: payload.guidanceScale,
      };

  const created = await cloudFetchJson(workerUrl, "/api/jobs", {
    method: "POST",
    body: {
      projectId: DEFAULT_PROJECT_ID,
      jobType,
      targetBackend: "nvidia_cuda",
      priority: 25,
      label: payload.jobLabel || `Relay ${jobType}`,
      prompt: payload.prompt || "",
      inputR2Key,
      params: jobParams,
    },
  });
  const jobId = created.id;
  if (!jobId) throw new Error("Cloud Studio /api/jobs did not return job id");

  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    const dash = await cloudFetchJson(workerUrl, "/api/dashboard");
    const row = (dash.jobs || []).find((j) => j.id === jobId);
    if (!row) continue;
    if (row.status === "completed") {
      if (!row.output_r2_key) throw new Error(`Cloud job ${jobId} completed without output_r2_key`);
      await downloadCloudR2ToFile(workerUrl, row.output_r2_key, outAbsPath);
      return typeof row.render_sec === "number" ? row.render_sec : null;
    }
    if (row.status === "failed" || row.status === "cancelled") {
      throw new Error(`Cloud job ${jobId} ${row.status}: ${row.error || "unknown error"}`);
    }
  }
  throw new Error(`Cloud job ${jobId} timed out after ${timeoutSec}s`);
}
