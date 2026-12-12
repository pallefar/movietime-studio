/**
 * RTX 3090 Parallel Warm-Batch Orchestrator
 *
 * Runs Part V (*The Silmarillion Illustrated*, Z-Image-Turbo + LTX-Video-0.9.7) AND
 * all 3 x 22-minute Viral Growth Explainers (FLUX.1-dev 12B + MiniMax-H3-GGUF Q4_K)
 * on the Windows RTX 3090 (http://192.168.1.206:8789) in clean warm-model batches
 * so BOTH advance continuously in parallel with ZERO VRAM thrashing and ZERO models
 * downloaded onto the Mac!
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE, "package.json"));
const { Pool } = require("pg");

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}

const WORKER_URL = getArg("worker", process.env.COMPANION_URL || "http://192.168.1.206:8789").replace(/\/+$/, "");
const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const EXPORTS_ROOT = path.join(WORKSPACE, "exports", "explainers_h3");
const AI_CUTOFF_MS = Date.parse("2026-12-09T00:00:00Z");

const EXPLAINERS = [
  "01_morgoth_saurons_master",
  "02_beings_older_than_sauron",
  "03_untold_life_of_galadriel",
];

const PART5_SHOTS_PER_ROUND = 4;    // ~16 min warm Z-Image + LTX-Video batch (fewer swaps!)
const FLUX_PLATES_PER_EXPLAINER = 6; // 18 warm FLUX.1-dev plates (~10 min total)
const H3_CLIPS_PER_EXPLAINER = 3;    // 9 warm MiniMax-H3 Q4_K clips (~22 min total)

async function waitForWorkerHealthy(workerUrl, maxWaitSec = 180) {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const execFileAsync = promisify(execFile);
  const deadline = Date.now() + maxWaitSec * 1000;
  while (Date.now() < deadline) {
    try {
      const { stdout } = await execFileAsync(
        "curl",
        ["--noproxy", "*", "-sS", "--max-time", "5", `${workerUrl}/health`],
        { maxBuffer: 5 * 1024 * 1024 }
      );
      const j = JSON.parse(stdout);
      if (j && j.ok && !j.busy) return true;
      console.log(`  [WAIT] Worker ${workerUrl} busy=${j?.busy} (${j?.activeJob || "starting"}) — waiting 10s...`);
    } catch {
      console.log(`  [WAIT] Worker ${workerUrl} unreachable / restarting — waiting 10s...`);
    }
    await new Promise((r) => setTimeout(r, 10000));
  }
  return false;
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://movietime:movietime@localhost:5432/movietime",
});

function runNode(scriptRel, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(WORKSPACE, scriptRel), ...args], {
      cwd: WORKSPACE,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptRel} exited with code ${code}`));
    });
  });
}

function runPy(scriptRel, args) {
  return new Promise((resolve, reject) => {
    const py = [
      path.join(WORKSPACE, "companion-gpu-worker", ".venv", process.platform === "win32" ? "Scripts" : "bin", process.platform === "win32" ? "python.exe" : "python3"),
      "python3",
      "python",
    ].find((p) => !p.includes(path.sep) || fs.existsSync(p));
    const child = spawn(py, [path.join(WORKSPACE, scriptRel), ...args], {
      cwd: WORKSPACE,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptRel} exited with code ${code}`));
    });
  });
}

async function getPart5Remaining() {
  const ep = (
    await pool.query(
      "SELECT id FROM episodes WHERE project_id=$1 AND episode_number=5",
      [PROJECT_ID]
    )
  ).rows[0];
  if (!ep) return 0;
  const shots = (
    await pool.query("SELECT id, video_path FROM shots WHERE episode_id=$1", [ep.id])
  ).rows;
  let rem = 0;
  for (const s of shots) {
    const vp = s.video_path ? path.join(WORKSPACE, "data", s.video_path) : "";
    const ok = vp && fs.existsSync(vp) && fs.statSync(vp).size > 20_000 && fs.statSync(vp).mtimeMs >= AI_CUTOFF_MS;
    if (!ok) rem++;
  }
  return rem;
}

function getExplainerStatus(slug) {
  const spec = JSON.parse(fs.readFileSync(path.join(WORKSPACE, "scripts", "explainers", `${slug}.json`), "utf-8"));
  const outDir = path.join(EXPORTS_ROOT, slug);
  const beatsDir = path.join(outDir, "beats");
  const totalBeats = spec.beats.length;
  const heroBeats = spec.beats.filter((b) => b.heroH3);

  let fluxDone = 0;
  let h3Done = 0;
  for (const b of spec.beats) {
    const pad = String(b.beatIndex).padStart(3, "0");
    const fp = path.join(beatsDir, `b${pad}_flux.png`);
    if (fs.existsSync(fp) && fs.statSync(fp).size > 20_000) fluxDone++;
  }
  for (const b of heroBeats) {
    const pad = String(b.beatIndex).padStart(3, "0");
    const hp = path.join(beatsDir, `b${pad}_h3_raw.mp4`);
    if (fs.existsSync(hp) && fs.statSync(hp).size > 30_000) h3Done++;
  }
  const masterMp4 = path.join(outDir, `${slug}_20min_master.mp4`);
  const assembled = fs.existsSync(masterMp4) && fs.statSync(masterMp4).size > 5_000_000;
  return {
    slug,
    totalBeats,
    fluxDone,
    fluxRem: totalBeats - fluxDone,
    heroTotal: heroBeats.length,
    h3Done,
    h3Rem: heroBeats.length - h3Done,
    assembled,
    masterMp4,
  };
}

async function main() {
  console.log("=================================================================");
  console.log("RTX 3090 PARALLEL WARM-BATCH ORCHESTRATOR");
  console.log(`  Worker: ${WORKER_URL} (0 models stored on Mac!)`);
  console.log(`  Interleaving: Part V (${PART5_SHOTS_PER_ROUND} shots/round) <-> 3 Explainers (FLUX.1-dev + MiniMax-H3 Q4_K)`);
  console.log("=================================================================");

  let round = 0;
  const qaChecked = new Set();

  while (true) {
    round++;
    const part5Rem = await getPart5Remaining();
    const expStats = EXPLAINERS.map(getExplainerStatus);
    const totalFluxRem = expStats.reduce((s, e) => s + e.fluxRem, 0);
    const totalH3Rem = expStats.reduce((s, e) => s + e.h3Rem, 0);
    const totalUnassembled = expStats.filter((e) => !e.assembled).length;

    console.log(`\n[ROUND ${round}] Status: Part V remaining=${part5Rem}/183 | Explainers FLUX rem=${totalFluxRem}/180 | H3 rem=${totalH3Rem}/72 | Masters left=${totalUnassembled}/3`);
    for (const e of expStats) {
      console.log(`  - ${e.slug}: FLUX ${e.fluxDone}/${e.totalBeats} | H3 ${e.h3Done}/${e.heroTotal} | Master=${e.assembled ? "DONE" : "pending"}`);
    }

    if (part5Rem === 0 && totalFluxRem === 0 && totalH3Rem === 0 && totalUnassembled === 0) {
      console.log("\n🎉 ALL WORK COMPLETE! Part V (183/183) + All 3 x 22-min Explainers DONE!");
      break;
    }

    // Wait cleanly if Worker is restarting/updating or finishing a job
    await waitForWorkerHealthy(WORKER_URL, 180);

    // STEP A: Warm Explainer Batch on RTX 3090 (FLUX.1-dev plates first across all 3 explainers -> then MiniMax-H3 Q4_K clips!)
    if (totalFluxRem > 0) {
      console.log(`\n[ROUND ${round} · A] Running warm FLUX.1-dev batch across all 3 explainers on RTX 3090...`);
      for (const e of expStats) {
        if (e.fluxRem === 0) continue;
        try {
          await runNode("scripts/produce_h3_explainers.mjs", [
            "--worker", WORKER_URL,
            "--scripts", e.slug,
            "--phase", "flux",
            "--max-flux", String(FLUX_PLATES_PER_EXPLAINER),
          ]);
        } catch (err) {
          console.error(`  [WARN] FLUX batch error for ${e.slug}:`, err.message);
        }
      }
    } else if (totalH3Rem > 0) {
      console.log(`\n[ROUND ${round} · A] Running warm MiniMax-H3-GGUF (Q4_K) batch across all 3 explainers on RTX 3090...`);
      for (const e of expStats) {
        if (e.h3Rem === 0) continue;
        try {
          await runNode("scripts/produce_h3_explainers.mjs", [
            "--worker", WORKER_URL,
            "--scripts", e.slug,
            "--phase", "h3",
            "--max-h3", String(H3_CLIPS_PER_EXPLAINER),
          ]);
        } catch (err) {
          console.error(`  [WARN] H3 batch error for ${e.slug}:`, err.message);
        }
      }
    }

    // STEP B: Assemble any explainer whose 60 FLUX plates + 24 H3 clips are 100% done (runs on Mac CPU — 0 GPU!)
    for (const slug of EXPLAINERS) {
      const st = getExplainerStatus(slug);
      if (st.fluxRem === 0 && st.h3Rem === 0 && !st.assembled) {
        console.log(`\n[ROUND ${round} · B] Assembling 1080p Dual-Track Master for ${slug} on Mac CPU...`);
        try {
          await runNode("scripts/produce_h3_explainers.mjs", [
            "--worker", WORKER_URL,
            "--scripts", slug,
            "--phase", "assemble",
          ]);
          if (!qaChecked.has(slug)) {
            await runPy("scripts/video_preupload_qa_gate.py", ["--check", st.masterMp4]);
            qaChecked.add(slug);
          }
        } catch (err) {
          console.error(`  [WARN] Assembly/QA error for ${slug}:`, err.message);
        }
      }
    }

    // STEP C: Warm Part V Batch on RTX 3090 (Z-Image-Turbo -> LTX-Video-0.9.7, 3 shots/round)
    if (part5Rem > 0) {
      console.log(`\n[ROUND ${round} · C] Running warm Part V batch (${PART5_SHOTS_PER_ROUND} shots) on RTX 3090...`);
      try {
        await runNode("scripts/produce_episode_rtx3090.mjs", [
          "--episode", "5",
          "--worker", WORKER_URL,
          "--batch-size", String(PART5_SHOTS_PER_ROUND),
          "--limit", String(PART5_SHOTS_PER_ROUND),
        ]);
      } catch (err) {
        console.error(`  [WARN] Part V batch error:`, err.message);
      }
    }
  }

  await pool.end();
}

main().catch(async (err) => {
  console.error("[FATAL]", err);
  await pool.end();
  process.exit(1);
});
