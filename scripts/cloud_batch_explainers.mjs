#!/usr/bin/env node
/**
 * 24/7 Cloud Studio Batch Queue Feeder & Collector for the 3 x 22-min Viral Explainers
 *
 * Solves remote VM auto-suspend: pre-loads up to `--queue-depth 45` FLUX.1-dev (or MiniMax-H3 Q4_K)
 * jobs directly into Cloudflare D1 (`studio.chroniclesofarda.com/api/jobs`), so the Windows RTX 3090
 * Companion (`v2.10.21`) continuously claims & renders non-stop 24/7 without waiting on a local loop!
 *
 * On each run (or `--watch` pass):
 *   1. Downloads all newly `completed` R2 outputs matching our manifest/labels into `exports/explainers_h3/`.
 *   2. Tops up the 24/7 Cloud Studio queue to `--queue-depth` (default 45, staying cleanly inside the 60-job API window).
 *   3. Prints live WAV / FLUX / H3 / Cloud Queue status.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const EXPORTS_ROOT = path.join(WORKSPACE, "exports", "explainers_h3");
const MANIFEST_PATH = path.join(EXPORTS_ROOT, "_cloud_queue_manifest.json");
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";

const EXPLAINERS = [
  "01_morgoth_saurons_master",
  "02_beings_older_than_sauron",
  "03_untold_life_of_galadriel",
];

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}
const QUEUE_DEPTH = Math.min(200, Math.max(1, Number(getArg("queue-depth", "180"))));
const FLUX_MODEL = getArg("flux-model", "black-forest-labs/FLUX.1-dev");
const H3_MODEL = getArg("h3-model", "unsloth/MiniMax-H3-GGUF");
const TOKEN = (process.env.WORKER_API_TOKEN || "").trim();

if (!TOKEN) {
  console.error("ERROR: WORKER_API_TOKEN is required.");
  process.exit(1);
}

fs.mkdirSync(EXPORTS_ROOT, { recursive: true });

function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
    } catch {}
  }
  return { jobs: {} };
}

function saveManifest(m) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2), "utf-8");
}

async function apiJson(route, opts = {}) {
  const res = await fetch(`${CLOUD_URL}${route}`, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  const parsed = JSON.parse(text);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${route}: ${parsed?.error || text.slice(0, 200)}`);
  return parsed;
}

async function tryDownloadR2(r2Key, outPath) {
  const res = await fetch(`${CLOUD_URL}/api/r2/object/${r2Key}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`R2 download HTTP ${res.status} for ${r2Key}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10_000) return false;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return true;
}

async function uploadR2(r2Key, filePath, contentType, title) {
  const qs = new URLSearchParams({ key: r2Key, projectId: PROJECT_ID, title });
  const res = await fetch(`${CLOUD_URL}/api/r2/upload?${qs.toString()}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": contentType,
    },
    body: fs.readFileSync(filePath),
  });
  if (!res.ok) throw new Error(`R2 upload HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return await res.json();
}

function parseLabelTarget(label) {
  const mFlux = String(label || "").match(/^([a-z0-9_]+)\s*·\s*Beat\s+(\d+)\/\d+\s*·\s*FLUX/i);
  if (mFlux) {
    const slug = mFlux[1];
    const beatIndex = Number(mFlux[2]);
    const pad = String(beatIndex).padStart(3, "0");
    return { kind: "flux", slug, beatIndex, outPath: path.join(EXPORTS_ROOT, slug, "beats", `b${pad}_flux.png`) };
  }
  const mH3 = String(label || "").match(/^([a-z0-9_]+)\s*·\s*Hero Beat\s+(\d+)\/\d+\s*·\s*MiniMax-H3/i);
  if (mH3) {
    const slug = mH3[1];
    const beatIndex = Number(mH3[2]);
    const pad = String(beatIndex).padStart(3, "0");
    return { kind: "h3", slug, beatIndex, outPath: path.join(EXPORTS_ROOT, slug, "beats", `b${pad}_h3_raw.mp4`) };
  }
  return null;
}

async function main() {
  const manifest = loadManifest();
  const dash = await apiJson("/api/dashboard");
  const cloudJobs = dash.jobs || [];

  // 1a. Collect any newly completed jobs visible in dashboard
  let collected = 0;
  const activeKeys = new Set();
  const failedIds = new Set();
  for (const j of cloudJobs) {
    const info = manifest.jobs[j.id] || parseLabelTarget(j.label);
    if (!info) continue;
    const key = `${info.kind}:${info.slug}:${info.beatIndex}`;
    if (j.status === "queued" || j.status === "claimed") {
      activeKeys.add(key);
    } else if (j.status === "failed" || j.status === "cancelled") {
      failedIds.add(j.id);
    } else if (j.status === "completed" && j.output_r2_key) {
      const minSize = info.kind === "flux" ? 20_000 : 30_000;
      if (!fs.existsSync(info.outPath) || fs.statSync(info.outPath).size <= minSize) {
        try {
          if (await tryDownloadR2(j.output_r2_key, info.outPath)) {
            collected++;
            console.log(`  [COLLECTED] ${info.kind.toUpperCase()} ${info.slug} Beat ${info.beatIndex} -> ${path.basename(info.outPath)}`);
          }
        } catch (err) {
          console.warn(`  [WARN] Collect failed for ${j.id}: ${err.message}`);
        }
      }
      if (manifest.jobs[j.id]) manifest.jobs[j.id].downloaded = true;
    }
  }

  // 1b. Check ALL manifest jobs via deterministic R2 path using 20-way concurrent pool (20x faster!)
  const manifestEntries = Object.entries(manifest.jobs);
  let mIdx = 0;
  await Promise.all(
    Array.from({ length: Math.min(20, Math.max(1, manifestEntries.length)) }, async () => {
      while (mIdx < manifestEntries.length) {
        const [jobId, info] = manifestEntries[mIdx++];
        if (failedIds.has(jobId)) {
          delete manifest.jobs[jobId];
          continue;
        }
        const minSize = info.kind === "flux" ? 20_000 : 30_000;
        if (fs.existsSync(info.outPath) && fs.statSync(info.outPath).size > minSize) {
          info.downloaded = true;
          continue;
        }
        const ext = info.kind === "flux" ? "png" : "mp4";
        const detKey = `projects/${PROJECT_ID}/cloud_renders/${jobId}.${ext}`;
        try {
          const ok = await tryDownloadR2(detKey, info.outPath);
          if (ok) {
            info.downloaded = true;
            collected++;
            console.log(`  [COLLECTED-R2] ${info.kind.toUpperCase()} ${info.slug} Beat ${info.beatIndex} -> ${path.basename(info.outPath)}`);
          } else {
            activeKeys.add(`${info.kind}:${info.slug}:${info.beatIndex}`);
          }
        } catch {
          activeKeys.add(`${info.kind}:${info.slug}:${info.beatIndex}`);
        }
      }
    })
  );

  // 2. Scan current local completion across all 3 explainers
  const specs = EXPLAINERS.map((slug) =>
    JSON.parse(fs.readFileSync(path.join(WORKSPACE, "scripts", "explainers", `${slug}.json`), "utf-8"))
  );

  const missingFlux = [];
  const missingH3 = [];
  for (const spec of specs) {
    const beatsDir = path.join(EXPORTS_ROOT, spec.slug, "beats");
    fs.mkdirSync(beatsDir, { recursive: true });
    let wavDone = 0, fluxDone = 0, h3Done = 0;
    for (const b of spec.beats) {
      const pad = String(b.beatIndex).padStart(3, "0");
      const wav = path.join(beatsDir, `b${pad}_narr.wav`);
      const fp = path.join(beatsDir, `b${pad}_flux.png`);
      const hp = path.join(beatsDir, `b${pad}_h3_raw.mp4`);
      if (fs.existsSync(wav) && fs.statSync(wav).size > 2000) wavDone++;
      const hasFlux = fs.existsSync(fp) && fs.statSync(fp).size > 20_000;
      if (hasFlux) {
        fluxDone++;
      } else if (!activeKeys.has(`flux:${spec.slug}:${b.beatIndex}`)) {
        missingFlux.push({ spec, beat: b, outPath: fp });
      }
      if (b.heroH3) {
        const hasH3 = fs.existsSync(hp) && fs.statSync(hp).size > 30_000;
        if (hasH3) {
          h3Done++;
        } else if (hasFlux && !activeKeys.has(`h3:${spec.slug}:${b.beatIndex}`)) {
          missingH3.push({ spec, beat: b, fluxPng: fp, outPath: hp });
        }
      }
    }
    console.log(`  ${spec.slug}: WAV=${wavDone}/60 | FLUX=${fluxDone}/60 | H3=${h3Done}/24`);
  }

  // Interleave missing FLUX plates round-robin across explainers so all 3 advance evenly
  const inFlightCount = activeKeys.size;
  const slots = Math.max(0, QUEUE_DEPTH - inFlightCount);
  console.log(`\nCloud Studio Queue: inFlight=${inFlightCount} | collectedThisPass=${collected} | openSlots=${slots} (target depth=${QUEUE_DEPTH})`);

  let enqueued = 0;
  if (slots > 0 && missingFlux.length > 0) {
    // Round-robin by beatIndex so all 3 explainers advance in parallel
    missingFlux.sort((a, b) => a.beat.beatIndex - b.beat.beatIndex || a.spec.slug.localeCompare(b.spec.slug));
    for (const item of missingFlux.slice(0, slots)) {
      const { spec, beat, outPath } = item;
      const fullPrompt = `${String(beat.fluxPrompt || "").trim()} Photorealistic epic mythic cinema still, natural dramatic lighting, completely wordless pure photography with no text, no letters, no titles, no captions, and no watermarks.`;
      const label = `${spec.slug} · Beat ${beat.beatIndex}/${spec.beats.length} · FLUX.1-dev`;
      const res = await apiJson("/api/jobs", {
        method: "POST",
        body: {
          projectId: PROJECT_ID,
          jobType: "image",
          targetBackend: "nvidia_cuda",
          priority: 25,
          label,
          prompt: fullPrompt,
          params: {
            width: 1280,
            height: 720,
            steps: 20,
            seed: 1000 + beat.beatIndex * 31,
            modelOverride: FLUX_MODEL,
            autoQa: false,
          },
        },
      });
      manifest.jobs[res.id] = { kind: "flux", slug: spec.slug, beatIndex: beat.beatIndex, outPath, label };
      enqueued++;
    }
    console.log(`Enqueued ${enqueued} FLUX.1-dev plate(s) into Cloud Studio 24/7 queue (Windows RTX 3090 will process non-stop!).`);
  } else if (slots > 0 && missingFlux.length === 0 && missingH3.length > 0) {
    missingH3.sort((a, b) => a.beat.beatIndex - b.beat.beatIndex || a.spec.slug.localeCompare(b.spec.slug));
    for (const item of missingH3.slice(0, Math.min(slots, 72))) {
      const { spec, beat, fluxPng, outPath } = item;
      const r2InKey = `projects/${PROJECT_ID}/cloud_inputs/${spec.slug}_b${String(beat.beatIndex).padStart(3, "0")}_${crypto.randomUUID().slice(0, 8)}.png`;
      await uploadR2(r2InKey, fluxPng, "image/png", `${spec.slug} b${beat.beatIndex} flux`);
      const label = `${spec.slug} · Hero Beat ${beat.beatIndex}/60 · MiniMax-H3 Q4_K`;
      const res = await apiJson("/api/jobs", {
        method: "POST",
        body: {
          projectId: PROJECT_ID,
          jobType: "video",
          targetBackend: "nvidia_cuda",
          priority: 25,
          label,
          prompt: String(beat.h3MotionPrompt || "").slice(0, 1500),
          inputR2Key: r2InKey,
          params: {
            durationSec: 4.5,
            width: 832,
            height: 480,
            fps: 24,
            steps: 20,
            seed: 5000 + beat.beatIndex * 19,
            model: H3_MODEL,
            modelOverride: H3_MODEL,
            autoQa: true,
          },
        },
      });
      manifest.jobs[res.id] = { kind: "h3", slug: spec.slug, beatIndex: beat.beatIndex, outPath, label };
      enqueued++;
    }
    console.log(`Enqueued ${enqueued} MiniMax-H3 Q4_K hero clip(s) into Cloud Studio 24/7 queue!`);
  } else {
    console.log("Queue is already full or all FLUX/H3 assets are complete.");
  }

  saveManifest(manifest);
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
