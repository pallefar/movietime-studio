#!/usr/bin/env node
/**
 * Unified Fleet Autopilot: collects Explainers + Part V in parallel, prints live GPU fleet telemetry,
 * and flags assembly/QA readiness across all 3 Explainers and Part V (181 active shots).
 */
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
const TOKEN = (process.env.WORKER_API_TOKEN || "").trim();

async function fetchFleet() {
  if (!TOKEN) return [];
  const res = await fetch(`${CLOUD_URL}/api/debug/unified`, {
    headers: { Authorization: `Bearer ${TOKEN}`, "User-Agent": "MovieTime-Fleet-Autopilot/2.10.23" },
  });
  if (!res.ok) return [];
  const d = await res.json();
  return d.workers || [];
}

async function main() {
  const t0 = Date.now();
  const [workers, expRes, p5Res] = await Promise.all([
    fetchFleet(),
    execFileAsync("node", [path.join(WORKSPACE, "scripts/cloud_batch_explainers.mjs"), "--queue-depth", "180"], { cwd: WORKSPACE, env: process.env }),
    execFileAsync("node", [path.join(WORKSPACE, "scripts/cloud_batch_part5.mjs"), "--max-kf", "0", "--max-vid", "0"], { cwd: WORKSPACE, env: process.env }),
  ]);

  console.log("=================================================================");
  console.log(`MOVIETIME FLEET AUTOPILOT REPORT (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  console.log("=================================================================");
  for (const w of workers) {
    console.log(`  [${w.online ? "ONLINE " : "OFFLINE"}] ${w.workerId} v${w.version} | ${w.gpuName || w.backend} | done=${w.jobsCompleted || 0} | active=${w.activeJob || "Idle"}`);
  }
  console.log("\n--- EXPLAINERS (3 x 22-MIN) ---");
  console.log(expRes.stdout.trim());
  console.log("\n--- PART V (181 ACTIVE SHOTS) ---");
  console.log(p5Res.stdout.trim());
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
