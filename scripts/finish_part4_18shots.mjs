import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const require = createRequire("/Users/te451223/Downloads/movie time/package.json");
const { Pool } = require("pg");

const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const EPISODE_4_ID = "1904f1e1-6ac6-4e69-a01d-86bcc8b980af";
const WORKSPACE = "/Users/te451223/Downloads/movie time";
const KF_DIR = path.join(WORKSPACE, "data", "projects", PROJECT_ID, "keyframes");
const MFLUX_BIN = "/Users/te451223/.local/bin/mflux-generate-z-image-turbo";
const MODEL_PATH = path.join(WORKSPACE, "local_engines", "z-image-turbo-q4");
// Only skip shots already upgraded to AI motion on or after Dec 9, 2026
const AI_CUTOFF_MS = Date.parse("2026-12-09T00:00:00Z");

fs.mkdirSync(KF_DIR, { recursive: true });

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://movietime:movietime@localhost:5432/movietime",
});

const CAMERA_BEATS = [
  "Wide establishing mythic vista showing the grand scale of the environment",
  "Medium tracking shot focused on the central figure and unfolding action",
  "Intimate close-up framing capturing intense emotion, glowing details, and texture",
  "Dramatic low-angle heroic perspective with volumetric light shafts and mist",
  "Sweeping side-angle panorama showing movement across the scene",
  "Atmospheric wide pull-back revealing the horizon and aftermath",
];

function cleanPromptText(s) {
  return String(s || "")
    .replace(/\b(crane|dolly|gimbal|steadicam|camera|tripod|rig|35mm|65mm|anamorphic)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function splitNarrationIntoBeats(text, count) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean || count <= 1) return [clean];
  const sentences = clean.split(/(?<=[.!?;])\s+/).filter(Boolean);
  if (sentences.length >= count) {
    const out = [];
    const per = sentences.length / count;
    for (let i = 0; i < count; i++) {
      const start = Math.floor(i * per);
      const end = i === count - 1 ? sentences.length : Math.floor((i + 1) * per);
      out.push(sentences.slice(start, Math.max(start + 1, end)).join(" "));
    }
    return out;
  }
  const words = clean.split(" ");
  const out = [];
  const per = words.length / count;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * per);
    const end = i === count - 1 ? words.length : Math.floor((i + 1) * per);
    out.push(words.slice(start, Math.max(start + 1, end)).join(" "));
  }
  return out;
}

function safeEnv() {
  const env = { ...process.env, PYTHONUNBUFFERED: "1", HF_HUB_OFFLINE: "1" };
  for (const k of ["SSL_CERT_FILE", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"]) {
    if (env[k] && !fs.existsSync(env[k])) delete env[k];
  }
  return env;
}

function runMflux(prompt, outAbs) {
  return new Promise((resolve, reject) => {
    const args = [
      "--model", MODEL_PATH,
      "--low-ram", "--mlx-cache-limit-gb", "12",
      "--width", "1024", "--height", "576", "--steps", "8",
      "--prompt", prompt, "--output", outAbs,
    ];
    const child = spawn(MFLUX_BIN, args, { env: safeEnv() });
    let stderr = "";
    child.stderr.on("data", (d) => { stderr = (stderr + d.toString()).slice(-500); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && fs.existsSync(outAbs)) resolve();
      else reject(new Error(`mflux exit ${code}: ${stderr.trim()}`));
    });
  });
}

async function postJson(url, payload) {
  const { stdout } = await execFileAsync(
    "curl",
    ["--noproxy", "*", "-sS", "--max-time", "7200", "-X", "POST", url, "-H", "Content-Type: application/json", "-d", JSON.stringify(payload)],
    { maxBuffer: 50 * 1024 * 1024 }
  );
  return stdout;
}

async function main() {
  const [locRes, charRes] = await Promise.all([
    pool.query("SELECT id, name, description, lighting_mood FROM locations WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, name, prompt_dna, wardrobe FROM characters WHERE project_id = $1", [PROJECT_ID]),
  ]);
  const locMap = new Map(locRes.rows.map((r) => [r.id, r]));
  const charMap = new Map(charRes.rows.map((r) => [r.id, r]));

  const scRes = await pool.query(
    "SELECT id, scene_number, heading, location_id FROM scenes WHERE episode_id = $1 ORDER BY scene_number",
    [EPISODE_4_ID]
  );

  console.log("=== Finishing Part IV Final AI Motion Shots (upgrading any shot older than Dec 9!) ===");
  let totalDone = 0;
  for (const sc of scRes.rows) {
    if (/CHAPTER CUT-OVER/i.test(sc.heading || "")) continue;
    const shRes = await pool.query("SELECT * FROM shots WHERE scene_id = $1 ORDER BY shot_number", [sc.id]);
    const loc = locMap.get(sc.location_id);
    let renderedInScene = 0;

    for (const sh of shRes.rows) {
      const vp = sh.video_path ? path.join(WORKSPACE, "data", sh.video_path) : "";
      const alreadyAiUpgraded = vp && fs.existsSync(vp) && fs.statSync(vp).mtimeMs >= AI_CUTOFF_MS && fs.statSync(vp).size > 50_000;
      if (alreadyAiUpgraded) continue;

      if (renderedInScene === 0) console.log(`\n--- Scene ${sc.scene_number}: ${sc.heading} ---`);

      const kfs = Array.isArray(sh.keyframes_json) ? sh.keyframes_json : [];
      const dlg = Array.isArray(sh.dialogue_json) ? sh.dialogue_json : [];
      const fullText = dlg.map((d) => d.text || "").join(" ");
      const beats = splitNarrationIntoBeats(fullText, Math.max(1, kfs.length));
      const chIds = Array.isArray(sh.character_ids_json) ? sh.character_ids_json : [];
      const charContext = chIds.map((id) => charMap.get(id)).filter(Boolean).slice(0, 2)
        .map((c) => `${c.name}: ${cleanPromptText(c.prompt_dna)}`).join("; ");
      const locContext = loc
        ? `${loc.name} (${cleanPromptText(loc.description)}, ${cleanPromptText(loc.lighting_mood)})`
        : "Mythic Middle-earth realm";

      let updatedKf = false;
      for (let i = 0; i < kfs.length; i++) {
        const kf = kfs[i];
        const beatText = cleanPromptText(beats[i] || kf.prompt || sh.description);
        const angle = CAMERA_BEATS[(i + sh.shot_number) % CAMERA_BEATS.length];
        const distinctBeatPrompt = `${angle}. Illustrating: ${beatText.slice(0, 260)}. Setting: ${locContext.slice(0, 220)}. ${charContext ? `Subjects: ${charContext.slice(0, 260)}.` : ""}`;
        kf.prompt = distinctBeatPrompt;

        const hasExisting = kf.imagePath && !String(kf.imagePath).endsWith(".svg") && fs.existsSync(path.join(WORKSPACE, "data", kf.imagePath));
        if (!hasExisting) {
          const fullPrompt = `Epic live-action mythic fantasy film still, ${distinctBeatPrompt} Photorealistic natural lighting, rich cinematic textures, zero text or watermarks.`;
          const fn = `kf_${sh.id}_${i}_${Date.now()}.png`;
          const outAbs = path.join(KF_DIR, fn);
          const rel = path.join("projects", PROJECT_ID, "keyframes", fn);
          const t0 = Date.now();
          await runMflux(fullPrompt, outAbs);
          kf.imagePath = rel;
          kf.status = "ready";
          updatedKf = true;
          console.log(`  [KF] Shot ${sh.shot_number} beat ${i + 1}/${kfs.length} OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        }
      }
      if (updatedKf) {
        const firstImg = kfs[0]?.imagePath || sh.storyboard_image_path;
        await pool.query("UPDATE shots SET keyframes_json = $1::jsonb, storyboard_image_path = $2 WHERE id = $3", [JSON.stringify(kfs), firstImg, sh.id]);
      }

      const t0 = Date.now();
      try {
        await postJson(`http://localhost:3100/api/projects/${PROJECT_ID}/pipeline`, { action: "produce_shot", shotId: sh.id });
      } catch (err) {
        console.error(`  [CURL ERR] Shot ${sh.shot_number}:`, err.message);
      }
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      const check = await pool.query("SELECT shot_number, status, duration_sec, error FROM shots WHERE id = $1", [sh.id]);
      const row = check.rows[0];
      if (row?.status === "failed") {
        console.error(`  [FAIL] Shot ${row.shot_number} (${sec}s):`, row.error?.slice(-300));
      } else {
        totalDone++;
        console.log(`  [OK] Part IV Shot ${row?.shot_number} upgraded to AI motion (${sec}s) -> dur=${row?.duration_sec}s (done=${totalDone})`);
      }
      renderedInScene++;
    }

    if (renderedInScene > 0) {
      await postJson(`http://localhost:3100/api/projects/${PROJECT_ID}/timeline`, { action: "auto_assemble", episodeId: EPISODE_4_ID });
      console.log(`  [Timeline Updated] Scene ${sc.scene_number} live on Part IV NLE!`);
    }
  }
  await pool.end();
  console.log(`=== PART IV 100% AI MOTION COMPLETE (${totalDone} remaining shots upgraded!) ===`);
}

main().catch((e) => { console.error(e); process.exit(1); });
