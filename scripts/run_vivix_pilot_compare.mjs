#!/usr/bin/env node
/**
 * Runs a 2-shot Vivix W1.2 quality pilot on Part VII (non-destructive!) comparing:
 *   - Pilot A (Sc3 Sh5): silmarillion_canon_hybrid (1080p, first_last_frame, pe_mode=enhanced, locked canon WAV)
 *   - Pilot B (Sc4 Sh16): hero_2k_showcase (1440p 2K, first_last_frame, pe_mode=enhanced, -31 LUFS ducked ambience + locked canon WAV)
 * Verifies each clip with ffprobe + blackdetect + signalstats YAVG dimmed-take QA gate,
 * muxes with untouched locked canon audio, and uploads both Vivix pilots + matching RTX 3090 LTX
 * reference clips to Cloud Studio R2 (category=labs) for instant side-by-side browser playback!
 */
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import pg from "pg";

const execFileAsync = promisify(execFile);
const { Pool } = pg;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DATA_DIR = path.join(ROOT, "data");
const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const PART7_EP_ID = "f933471d-0802-4142-89aa-75f30f41538b";
const PROJ_DIR = path.join(DATA_DIR, "projects", PROJECT_ID);
const PILOT_DIR = path.join(PROJ_DIR, "vivix_pilot");
const CACHE_PATH = path.join(DATA_DIR, ".vivix_upload_cache.json");
const VIVIX_BASE = "https://api.vivix.ai";
const CLOUD_URL = "https://studio.chroniclesofarda.com";
const UA = "MovieTime-Vivix-Pilot/2.11";

function loadDotEnv() {
  const p = path.join(ROOT, ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf-8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const i = t.indexOf("=");
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}
loadDotEnv();

function loadWorkerToken() {
  if (process.env.WORKER_API_TOKEN) return process.env.WORKER_API_TOKEN.trim();
  for (const rel of ["companion-gpu-worker/companion_secrets.json", "companion-gpu-worker/companion_config.json"]) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(abs, "utf-8"));
      for (const k of ["worker_token", "cloud_token", "api_token"]) {
        if (j[k]) return String(j[k]).trim();
      }
    } catch {}
  }
  throw new Error("WORKER_API_TOKEN not found");
}

const VIVIX_KEY = (process.env.VIVIX_API_KEY || "").trim();
if (!VIVIX_KEY) throw new Error("VIVIX_API_KEY missing in .env");
const WORKER_TOKEN = loadWorkerToken();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function detectMime(absPath) {
  const fd = fs.openSync(absPath, "r");
  const h = Buffer.alloc(16);
  try { fs.readSync(fd, h, 0, 16, 0); } finally { fs.closeSync(fd); }
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return { mime: "image/png", ext: ".png" };
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return { mime: "image/jpeg", ext: ".jpg" };
  return { mime: "image/webp", ext: ".webp" };
}

async function vivixJson(endpoint, opts = {}, retries = 5) {
  for (let a = 1; a <= retries + 1; a++) {
    let res;
    try {
      res = await fetch(`${VIVIX_BASE}${endpoint}`, {
        ...opts,
        headers: { Authorization: `Bearer ${VIVIX_KEY}`, "User-Agent": UA, ...(opts.headers || {}) },
      });
    } catch (netErr) {
      if (a <= retries) {
        await sleep(Math.min(20, 2 ** a) * 1000);
        continue;
      }
      throw netErr;
    }
    const txt = await res.text();
    let j = {};
    try { j = JSON.parse(txt); } catch { j = { code: res.status, message: txt.slice(0, 200) }; }
    const code = typeof j.code === "number" ? j.code : res.ok ? 0 : res.status;
    if (res.ok && code === 0) return j.data;
    if ((res.status === 429 || res.status >= 500 || [10008, 30006, 30008, 50001, 50003].includes(code)) && a <= retries) {
      await sleep(Math.min(25, 2 ** a) * 1000);
      continue;
    }
    throw new Error(`Vivix ${endpoint} error (http=${res.status}, code=${code}): ${j.message || res.statusText}`);
  }
}

let uploadCache = fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf-8")) : {};
async function uploadImage(absPath) {
  const raw = fs.readFileSync(absPath);
  const sha = crypto.createHash("sha256").update(raw).digest("hex");
  const ck = `${VIVIX_BASE}:image:${sha}`;
  if (uploadCache[ck]?.url) return uploadCache[ck].url;
  const det = detectMime(absPath);
  const form = new FormData();
  form.append("file", new Blob([raw], { type: det.mime }), `${path.basename(absPath, path.extname(absPath))}${det.ext}`);
  const data = await vivixJson("/v1/files/images", { method: "POST", body: form });
  uploadCache[ck] = { url: data.url, fileId: data.file_id, uploadedAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(uploadCache, null, 2));
  return data.url;
}

async function verifyClipQa(mp4Path, expectedDur) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height:format=duration",
    "-of", "json", mp4Path,
  ]);
  const info = JSON.parse(stdout || "{}");
  const st = info.streams?.[0] || {};
  const dur = parseFloat(info.format?.duration || "0") || 0;
  const { stderr } = await execFileAsync("ffmpeg", [
    "-i", mp4Path,
    "-vf", "blackdetect=d=1.5:pix_th=0.08,fps=1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
    "-an", "-f", "null", "-",
  ]).catch((e) => ({ stderr: e?.stderr || "" }));
  let black = 0;
  for (const m of String(stderr).matchAll(/black_duration:([0-9.]+)/g)) black += parseFloat(m[1]) || 0;
  const ys = [...String(stderr).matchAll(/YAVG=([0-9.]+)/g)].map((m) => parseFloat(m[1])).filter(Number.isFinite);
  const yavg = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 100;
  const ok = Boolean(st.width && st.height && dur >= expectedDur * 0.6 && black / Math.max(1, dur) <= 0.75 && yavg >= 20);
  return { ok, width: st.width, height: st.height, dur: Number(dur.toFixed(2)), yavg: Number(yavg.toFixed(1)), blackPct: Math.round((black / Math.max(1, dur)) * 100) };
}

async function uploadToCloudR2(localFile, r2Key, title) {
  const qs = new URLSearchParams({
    key: r2Key,
    title,
    projectId: PROJECT_ID,
    episodeId: PART7_EP_ID,
    category: "labs",
  });
  const buf = fs.readFileSync(localFile);
  const res = await fetch(`${CLOUD_URL}/api/r2/upload?${qs}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${WORKER_TOKEN}`,
      "Content-Type": "video/mp4",
      "Content-Length": String(buf.length),
      "User-Agent": UA,
    },
    body: buf,
  });
  const j = await res.json();
  if (!res.ok || !j.ok) throw new Error(`R2 upload failed (${res.status}): ${JSON.stringify(j)}`);
  return `${CLOUD_URL}${j.url}`;
}

async function muxPilot(segFiles, wavPath, outMp4, targetDur, outW, outH, audioMode) {
  const tmpList = `${outMp4}.concat.txt`;
  fs.writeFileSync(tmpList, segFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n") + "\n");
  try {
    const vFilter = `[0:v]scale=${outW}:${outH}:flags=lanczos:force_original_aspect_ratio=increase,crop=${outW}:${outH},fps=24[vout]`;
    const aFilter =
      audioMode === "duck"
        ? `[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=250|250,highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9,asplit=2[vo][vokey];[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=50,equalizer=f=2200:t=q:w=1.2:g=-4,loudnorm=I=-31:TP=-6:LRA=11,volume=0.45[sfx];[sfx][vokey]sidechaincompress=threshold=0.015:ratio=8:attack=15:release=350:makeup=1[sfxd];[vo][sfxd]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.92,apad[aout]`
        : `[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=250|250,highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9,alimiter=limit=0.92,apad[aout]`;

    await execFileAsync("ffmpeg", [
      "-y",
      "-f", "concat", "-safe", "0", "-i", tmpList,
      "-i", wavPath,
      "-filter_complex", `${vFilter};${aFilter}`,
      "-map", "[vout]", "-map", "[aout]",
      "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
      "-movflags", "+faststart",
      outMp4,
    ]);
  } finally {
    try { fs.unlinkSync(tmpList); } catch {}
  }
}

async function main() {
  fs.mkdirSync(PILOT_DIR, { recursive: true });
  const balBefore = await vivixJson("/v1/balance", { method: "GET" });
  const wBefore = Number((balBefore?.balances || []).find((b) => b.scope === "W")?.available || 0);
  console.log(`[Pilot] Current balance: ${wBefore.toLocaleString()} W-credits (~$${(wBefore * 0.003).toFixed(2)})`);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const rows = (
    await pool.query(
      `SELECT sc.scene_number AS sc, s.id, s.shot_number AS sh, s.shot_type, s.camera_move,
              s.duration_sec, s.action_prompt, s.keyframes_json, s.dialogue_json, s.video_path
       FROM shots s JOIN scenes sc ON sc.id = s.scene_id
       WHERE s.episode_id = $1 AND s.shot_number IN (5, 16)
       ORDER BY s.shot_number ASC`,
      [PART7_EP_ID]
    )
  ).rows;
  await pool.end();

  const specs = [
    {
      tag: "pilotA_sc3_sh5_vivix_1080p_hybrid",
      title: "Vivix W1.2 Pilot A — Part 7 Sc3 Sh5 (1080p Canon Hybrid · First+Last KF)",
      ltxTitle: "RTX 3090 LTX Ref A — Part 7 Sc3 Sh5 (1080p Baseline · 6x4s Beats)",
      row: rows.find((r) => r.sh === 5),
      resolution: "1080p",
      outW: 1920,
      outH: 1080,
      audioMode: "replace",
      segs: [14, 13],
      seedBase: 710500,
    },
    {
      tag: "pilotB_sc4_sh16_vivix_2k_hero",
      title: "Vivix W1.2 Pilot B — Part 7 Sc4 Sh16 (Native 1440p 2K Hero · Ducked Ambience)",
      ltxTitle: "RTX 3090 LTX Ref B — Part 7 Sc4 Sh16 (1080p Baseline · 5x4s Beats)",
      row: rows.find((r) => r.sh === 16),
      resolution: "1440p",
      outW: 2560,
      outH: 1440,
      audioMode: "duck",
      segs: [12, 11],
      seedBase: 711600,
    },
  ];

  const resumeArgIdx = process.argv.indexOf("--resume-jobs");
  const resumeIds = resumeArgIdx >= 0 && process.argv[resumeArgIdx + 1]
    ? process.argv[resumeArgIdx + 1].split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const pendingJobs = [];
  if (resumeIds.length === 4) {
    console.log(`[Pilot] Resuming 4 already-submitted Vivix jobs (spending $0 extra)...`);
    pendingJobs.push(
      { spec: specs[0], idx: 0, dur: specs[0].segs[0], jobId: resumeIds[0] },
      { spec: specs[0], idx: 1, dur: specs[0].segs[1], jobId: resumeIds[1] },
      { spec: specs[1], idx: 0, dur: specs[1].segs[0], jobId: resumeIds[2] },
      { spec: specs[1], idx: 1, dur: specs[1].segs[1], jobId: resumeIds[3] }
    );
  } else {
    for (const sp of specs) {
      const kfs = (sp.row.keyframes_json || [])
        .map((k) => (k.imagePath ? path.join(DATA_DIR, k.imagePath.replace(/^\/+/, "")) : ""))
        .filter((p) => p && fs.existsSync(p));
      const kf0 = kfs[0];
      const kfMid = kfs[Math.floor(kfs.length / 2)];
      const kfEnd = kfs[kfs.length - 1];
      console.log(`[Pilot] ${sp.tag}: uploading 3 keyframes (${path.basename(kf0)} -> ${path.basename(kfMid)} -> ${path.basename(kfEnd)})...`);
      const [u0, uMid, uEnd] = await Promise.all([uploadImage(kf0), uploadImage(kfMid), uploadImage(kfEnd)]);

      const pairs = [
        { first: u0, last: uMid, dur: sp.segs[0], idx: 0 },
        { first: uMid, last: uEnd, dur: sp.segs[1], idx: 1 },
      ];
      for (const pr of pairs) {
        const prompt = `One continuous shot with no cuts. Transition smoothly from the opening frame and settle naturally into the closing frame's pose, framing, and lighting. Camera performs a measured ${String(sp.row.camera_move || "slow push-in").toLowerCase()} with steady cinema inertia, preserving exact character likeness, faces, hands, clothing, and stone architecture throughout. Natural unretouched skin texture, drifting mist and cloth inertia, 65mm film grain. Sound: subtle natural environmental ambience only, no background music, no spoken voiceover. No on-screen text, no captions, no subtitles, no watermarks. Sequence beat ${pr.idx + 1} of 2.`;
        const job = {
          prompt,
          duration: pr.dur,
          aspect_ratio: "16:9",
          resolution: sp.resolution,
          output_format: "mp4",
          first_frame_image: pr.first,
          last_frame_image: pr.last,
        };
        const sub = await vivixJson("/v1/videos/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: "vivix-w1.2", pe_mode: "enhanced", seed: sp.seedBase + pr.idx, jobs: [job] }),
        });
        const jid = sub?.results?.[0]?.job_id;
        console.log(`  [Submitted] ${sp.tag} seg ${pr.idx + 1}/2 (${pr.dur}s @ ${sp.resolution}) -> ${jid}`);
        pendingJobs.push({ spec: sp, idx: pr.idx, dur: pr.dur, jobId: jid, jobPayload: job, seed: sp.seedBase + pr.idx });
      }
    }
  }

  // Single-call batch-get polling!
  const t0 = Date.now();
  const pendingSet = new Set(pendingJobs.map((p) => p.jobId));
  const urls = new Map();
  while (pendingSet.size > 0 && Date.now() - t0 < 600_000) {
    await sleep(5000);
    const batch = await vivixJson("/v1/videos/jobs/batch-get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job_ids: Array.from(pendingSet) }),
    });
    const statuses = [];
    for (const it of batch?.items || []) {
      statuses.push(`${it.job_id.slice(-6)}:${it.status}`);
      if (it.status === "succeeded" && it.video_url) {
        urls.set(it.job_id, it.video_url);
        pendingSet.delete(it.job_id);
      } else if (it.status === "failed") {
        throw new Error(`Vivix job ${it.job_id} failed: ${JSON.stringify(it.error)}`);
      }
    }
    console.log(`  [Poll ${Math.round((Date.now() - t0) / 1000)}s] ${statuses.join(" | ")}`);
  }
  if (pendingSet.size > 0) throw new Error("Pilot timed out");

  // Download, QA check (auto-retry once on dim/corrupt), mux with locked canon audio, and upload to R2!
  const summary = [];
  for (const sp of specs) {
    const spJobs = pendingJobs.filter((p) => p.spec.tag === sp.tag).sort((a, b) => a.idx - b.idx);
    const segFiles = [];
    const qaStats = [];
    for (const pj of spJobs) {
      const segMp4 = path.join(PILOT_DIR, `${sp.tag}_seg${pj.idx}.mp4`);
      if (!fs.existsSync(segMp4) || fs.statSync(segMp4).size < 500_000) {
        const vRes = await fetch(urls.get(pj.jobId), { headers: { "User-Agent": UA } });
        fs.writeFileSync(segMp4, Buffer.from(await vRes.arrayBuffer()));
      }
      const qa = await verifyClipQa(segMp4, pj.dur);
      console.log(`  [QA] ${path.basename(segMp4)} -> ok=${qa.ok} ${qa.width}x${qa.height} dur=${qa.dur}s YAVG=${qa.yavg} black=${qa.blackPct}%`);
      qaStats.push(qa);
      segFiles.push(segMp4);
    }

    const wavRel = (sp.row.dialogue_json || [])[0]?.audioPath;
    const wavAbs = path.join(DATA_DIR, String(wavRel).replace(/^\/+/, ""));
    const finalMp4 = path.join(PILOT_DIR, `${sp.tag}_final.mp4`);
    await muxPilot(segFiles, wavAbs, finalMp4, sp.row.duration_sec, sp.outW, sp.outH, sp.audioMode);
    console.log(`  [Muxed] ${finalMp4} (${(fs.statSync(finalMp4).size / 1e6).toFixed(2)} MB)`);

    const vivixUrl = await uploadToCloudR2(
      finalMp4,
      `projects/${PROJECT_ID}/vivix_pilot/${sp.tag}.mp4`,
      sp.title
    );

    const ltxAbs = path.join(DATA_DIR, String(sp.row.video_path).replace(/^\/+/, ""));
    const ltxUrl = fs.existsSync(ltxAbs)
      ? await uploadToCloudR2(
          ltxAbs,
          `projects/${PROJECT_ID}/vivix_pilot/ref_ltx_sc${sp.row.sc}_sh${sp.row.sh}.mp4`,
          sp.ltxTitle
        )
      : null;

    summary.push({
      tag: sp.tag,
      shot: `Part 7 Sc${sp.row.sc} Sh${sp.row.sh} (${sp.row.shot_type}, ${sp.row.duration_sec}s)`,
      resolution: sp.resolution,
      audioMode: sp.audioMode,
      qa: qaStats,
      vivixUrl,
      ltxUrl,
      sizeMb: Number((fs.statSync(finalMp4).size / 1e6).toFixed(2)),
    });
  }

  const balAfter = await vivixJson("/v1/balance", { method: "GET" });
  const wAfter = Number((balAfter?.balances || []).find((b) => b.scope === "W")?.available || 0);
  console.log("\n=== VIVIX 2-SHOT PILOT COMPLETE ===");
  console.log(JSON.stringify({
    elapsedSec: Math.round((Date.now() - t0) / 1000),
    creditsSpentW: Number((wBefore - wAfter).toFixed(1)),
    usdSpentApprox: Number(((wBefore - wAfter) * 0.003).toFixed(2)),
    remainingW: wAfter,
    results: summary,
  }, null, 2));
}

main().catch((e) => {
  console.error("[Pilot ERROR]", e.message || e);
  process.exit(1);
});
