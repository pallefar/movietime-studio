#!/usr/bin/env node
/**
 * Parallel Saga Native-MLX Queue Feeder & Collector for Part VI
 * (*Túrin Turambar — The Children of Húrin*, Episode 6)
 *
 * Designed specifically for Apple Silicon Mac M5 Max (`apple_mlx_mps`) so Part VI renders
 * in parallel while the Windows RTX 3090 finishes Part V + Explainers — with ZERO heavy CUDA
 * model downloads onto the Mac!
 *
 * Pipeline order enforced automatically:
 *   1. Character Evolution Gate (`scripts/ensure_episode_characters.py --episode 6 --backend apple_mlx_mps`)
 *      -> Generates new Part VI characters (Morwen, Nienor, Mîm, Finduilas) & evolved looks (Túrin Mormegil,
 *         full-grown Glaurung, winter-worn Beleg) into `part6_evolution` (NEVER overwriting `series_canon`!).
 *   2. Keyframes -> `Tongyi-MAI/Z-Image-Turbo` (1024x576, 8 steps, targetBackend='apple_mlx_mps')
 *   3. Native MLX Video -> `dgrauet/ltx-2.3-mlx-q4` (896x512 16:9, <=4.0s anti-morphing cap, targetBackend='apple_mlx_mps')
 *
 * Strictly preserves any locked canon `dlg_*.wav` audio files untouched!
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE, "package.json"));
const { Pool } = require("pg");

const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const EPISODE_NUM = 6;
const EP6_ID = "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d";
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
const TOKEN = (process.env.WORKER_API_TOKEN || "").trim();

const DATA_DIR = path.join(WORKSPACE, "data");
const PROJ_DIR = path.join(DATA_DIR, "projects", PROJECT_ID);
const KF_DIR = path.join(PROJ_DIR, "keyframes");
const VID_DIR = path.join(PROJ_DIR, "videos");
const MANIFEST_PATH = path.join(PROJ_DIR, "_part6_cloud_queue_manifest.json");

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}
const MAX_KF_ENQUEUE = Number(getArg("max-kf", "400"));
const MAX_VID_ENQUEUE = Number(getArg("max-vid", "100"));
const TARGET_BACKEND = getArg("backend", "apple_mlx_mps");
const IMAGE_MODEL = getArg("image-model", "Tongyi-MAI/Z-Image-Turbo");
const VIDEO_MODEL = getArg("video-model", "dgrauet/ltx-2.3-mlx-q4");
const SKIP_CHAR_CHECK = argv.includes("--skip-characters");
const DRY_RUN = argv.includes("--dry-run");

if (!TOKEN && !DRY_RUN) {
  console.error("ERROR: WORKER_API_TOKEN is required.");
  process.exit(1);
}

for (const d of [KF_DIR, VID_DIR]) fs.mkdirSync(d, { recursive: true });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://movietime:movietime@localhost:5432/movietime",
});

function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    try { return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8")); } catch {}
  }
  return { kfJobs: {}, vidJobs: {} };
}
function saveManifest(m) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2));
}

async function cloudJson(route, method = "GET", body = null) {
  const res = await fetch(`${CLOUD_URL}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${route} -> HTTP ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

async function runCharacterEvolutionGate() {
  if (SKIP_CHAR_CHECK) return;
  const script = path.join(WORKSPACE, "scripts", "ensure_episode_characters.py");
  if (!fs.existsSync(script)) return;
  const py = process.platform === "win32" ? "python" : "python3";
  const args = [script, "--episode", "6", "--backend", TARGET_BACKEND];
  if (DRY_RUN) args.push("--dry-run");
  console.log(`[Part VI · Character Evolution] Checking new & evolved Part VI portraits on ${TARGET_BACKEND}...`);
  try {
    const { stdout } = await execFileAsync(py, args, {
      cwd: WORKSPACE,
      env: { ...process.env, WORKER_API_TOKEN: TOKEN, STUDIO_CLOUD_URL: CLOUD_URL },
      timeout: 120_000,
    });
    const line = stdout.split(/\r?\n/).reverse().find((l) => l.startsWith("CHARACTER_EVOLUTION_RESULT:"));
    if (line) {
      const res = JSON.parse(line.slice("CHARACTER_EVOLUTION_RESULT:".length));
      console.log(
        `[Part VI · Character Evolution] Ready=${res.alreadyReadyCount}/${res.totalPlanned}, Missing/Evolved=${res.missingOrEvolvedCount}, Enqueued=${res.enqueuedCount}`
      );
    }
  } catch (err) {
    console.warn(`[Part VI · Character Evolution] Warning: ${err.message}`);
  }
}

async function main() {
  console.log(`=== Parallel Saga Part VI Runner (backend=${TARGET_BACKEND}, image=${IMAGE_MODEL}, video=${VIDEO_MODEL}) ===`);

  // Step 1: Always ensure new & evolved Part VI character portraits are queued first!
  await runCharacterEvolutionGate();

  // Step 2: Check local PostgreSQL for Part VI shots
  const { rows: shots } = await pool.query(
    `SELECT s.id, s.shot_number, s.action_prompt, s.duration_sec, s.keyframes_json, s.dialogue_json,
            sc.scene_number, sc.heading AS scene_title
     FROM shots s
     LEFT JOIN scenes sc ON sc.id = s.scene_id
     WHERE s.episode_id = $1
     ORDER BY sc.scene_number ASC NULLS LAST, s.shot_number ASC`,
    [EP6_ID]
  );

  if (!shots.length) {
    console.log(
      "[Part VI] 0 Part VI shots found in this host's local PostgreSQL yet. " +
      "Character Evolution portraits for Part VI have been checked/queued! " +
      "Once the Mac Companion syncs local Part VI scenes/shots (part6_canon) or Part VI script is generated in Studio, " +
      "re-run this script to feed all Part VI keyframes + MLX videos onto apple_mlx_mps."
    );
    await pool.end();
    return;
  }

  const manifest = loadManifest();
  let kfQueued = 0;
  let vidQueued = 0;

  // Hydrate completed Part VI keyframe outputR2Keys via deterministic R2 HEAD (zero D1 reads!)
  if (!DRY_RUN) {
    const pendingKf = Object.values(manifest.kfJobs || {}).filter((e) => e?.jobId && !e.outputR2Key);
    if (pendingKf.length > 0) {
      let hydrated = 0;
      let idx = 0;
      await Promise.all(
        Array.from({ length: Math.min(20, pendingKf.length) }, async () => {
          while (idx < pendingKf.length) {
            const entry = pendingKf[idx++];
            const r2Key = `projects/${PROJECT_ID}/cloud_renders/${entry.jobId}.png`;
            try {
              const res = await fetch(`${CLOUD_URL}/api/r2/object/${r2Key}`, {
                method: "HEAD",
                headers: { Authorization: `Bearer ${TOKEN}` },
              });
              if (res.ok) {
                entry.outputR2Key = r2Key;
                entry.status = "completed";
                hydrated++;
              }
            } catch {}
          }
        })
      );
      if (hydrated > 0) {
        console.log(`[Part VI] Hydrated ${hydrated}/${pendingKf.length} completed keyframe R2 keys.`);
        saveManifest(manifest);
      }
    }
  }

  for (const sh of shots) {
    const shotKey = `p6_s${String(sh.scene_number || 1).padStart(2, "0")}_sh${String(sh.shot_number).padStart(3, "0")}`;
    const prompt = String(sh.action_prompt || "").trim();
    if (!prompt) continue;

    if (!manifest.kfJobs[shotKey] && kfQueued < MAX_KF_ENQUEUE) {
      if (DRY_RUN) {
        kfQueued++;
      } else {
        const enq = await cloudJson("/api/jobs", "POST", {
          projectId: PROJECT_ID,
          episodeId: EP6_ID,
          shotId: sh.id,
          jobType: "image",
          targetBackend: TARGET_BACKEND,
          priority: 26,
          label: `Part 6 · Sc${sh.scene_number || 1} Sh${sh.shot_number} Keyframe`,
          prompt: `${prompt}, painterly Alan Lee and John Howe First Age Tolkien oil illustration, cinematic chiaroscuro lighting, no text`,
          params: {
            width: 1024,
            height: 576,
            steps: 8,
            modelOverride: IMAGE_MODEL,
            autoQa: true,
          },
        });
        manifest.kfJobs[shotKey] = { jobId: enq.id, shotId: sh.id, status: "queued" };
        kfQueued++;
      }
    }

    // If keyframe already completed & uploaded to R2, queue native MLX LTX-2.3 video!
    const kfEntry = manifest.kfJobs[shotKey];
    if (kfEntry?.outputR2Key && !manifest.vidJobs[shotKey] && vidQueued < MAX_VID_ENQUEUE) {
      if (DRY_RUN) {
        vidQueued++;
      } else {
        const dur = Math.min(4.0, Math.max(2.5, Number(sh.duration_sec || 3.5)));
        const enq = await cloudJson("/api/jobs", "POST", {
          projectId: PROJECT_ID,
          episodeId: EP6_ID,
          shotId: sh.id,
          jobType: "video",
          targetBackend: TARGET_BACKEND,
          priority: 22,
          label: `Part 6 · Sc${sh.scene_number || 1} Sh${sh.shot_number} MLX Video`,
          prompt: `${prompt}, subtle natural breathing and cloak motion, steady cinematic framing, no morphing`,
          inputR2Key: kfEntry.outputR2Key,
          params: {
            width: 896,
            height: 512,
            fps: 24,
            steps: 20,
            durationSec: dur,
            model: VIDEO_MODEL,
            modelOverride: VIDEO_MODEL,
            autoQa: true,
          },
        });
        manifest.vidJobs[shotKey] = { jobId: enq.id, shotId: sh.id, status: "queued" };
        vidQueued++;
      }
    }
  }

  if (!DRY_RUN) saveManifest(manifest);
  console.log(`[Part VI] Done: ${shots.length} shots scanned, ${kfQueued} keyframes queued, ${vidQueued} MLX videos queued (dryRun=${DRY_RUN}).`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
