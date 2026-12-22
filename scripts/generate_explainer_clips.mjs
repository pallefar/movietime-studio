#!/usr/bin/env node
/**
 * Generate real photorealistic I2V motion clips for all 4 Chronicles of Arda explainers
 * via the local Apple Silicon MLX / RTX 3090 Companion Worker (/render/video).
 *
 * Reads:  explainer-styles/<styleId>/media/beat1.jpg .. beat4.jpg
 * Writes: data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/explainer_experiments/<styleId>/clips/beat1.mp4 .. beat4.mp4
 *
 * Usage:
 *   NO_PROXY=127.0.0.1,localhost node scripts/generate_explainer_clips.mjs --style all
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getWorkerDiagnostics, renderRemoteBinary } from "./lib/rtx3090_client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EXP_ROOT = path.join(
  ROOT,
  "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/explainer_experiments"
);

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}
const hasFlag = (name) => argv.includes(`--${name}`);

const styleArg = getArg("style", "all");
const workerUrl = getArg("worker", "http://127.0.0.1:8789").replace(/\/+$/, "");
const seedOffset = Number(getArg("seed-offset", "0"));
const force = hasFlag("force");

const GUARDRAIL =
  "Photorealistic 65mm live-action film shot, steady geometry and natural physical lighting, zero morphing. Completely wordless silent photography with strictly ZERO text, no subtitles, no letters, no titles, no runes, no signs, no watermarks.";

const STYLE_PROMPTS = {
  "arda-war-map-3d": [
    `Slow sweeping aerial drone glide over mist-draped green highlands toward distant smoking black volcanic peaks, drifting low clouds and wind in highland grass. ${GUARDRAIL}`,
    `Dramatic slow zoom as volcanic peaks erupt violently into the night sky, glowing molten lava rivers surging steadily forward and rising pyroclastic embers. ${GUARDRAIL}`,
    `Steady cinematic lateral push through burning ancient pine forest as fire-lit ash swirls and flames flicker across shadowed dragon silhouettes. ${GUARDRAIL}`,
    `Slow contemplative camera pull-back over smoldering volcanic ash plain, pale grey smoke drifting slowly across charred silver banners and glowing cinders. ${GUARDRAIL}`,
  ],
  "arda-noir-dossier": [
    `Macro slow dolly push across antique candlelit oak desk, warm candle flame gently flickering across weathered brass armillary sphere rings and blank aged parchment. ${GUARDRAIL}`,
    `Measured wide cinematic tracking shot behind two sea-blue cloaked travelers walking slowly eastward across wind-swept golden steppes, cloaks billowing gently in wind. ${GUARDRAIL}`,
    `Slow reverent vertical tilt upward inside shadowed eastern basalt sanctuary, pale blue incense smoke drifting slowly through warm shafts of dust-filled sunlight. ${GUARDRAIL}`,
    `Atmospheric twilight static hold with subtle handheld breath, distant torch flames flickering across a hazy mountain gorge while two cloaked watchers stand motionless on the foreground ridge. ${GUARDRAIL}`,
  ],
  "arda-cosmic-scale": [
    `Taut low-angle cinematic push inside a volcanic cavern, swirling ash and roaring orange fire plumes billowing steadily behind the towering horned shadow demon facing the small silver knight. ${GUARDRAIL}`,
    `Slow steady tripod camera push-in inside a quiet dim stone cavern hall. A massive crimson-bronze winged reptile breathes slowly atop glinting gold coins while fine dust motes drift gently through pale light beams and warm ember glow flickers softly in its throat. Pure raw unedited camera footage.`,
    `Sweeping epic riverside track past a 120-meter wingless golden dragon coiled across a shattered stone bridge, boiling river mist and rushing water spray rising steadily. ${GUARDRAIL}`,
    `Awe-inspiring IMAX storm-sky crane drift as colossal black dragon wings bank slowly above shattering lava-and-snow volcanic peaks while a tiny radiant starlight ship holds steady high above. ${GUARDRAIL}`,
  ],
  "arda-storybook-cutout": [
    `Dreamlike slow cosmic drift through luminous liquid-gold deep space nebula clouds and shimmering emerald aurora curtains, distant stars twinkling steadily. ${GUARDRAIL}`,
    `Serene slow upward push toward radiant translucent angelic figures on sunlit cloud peaks, sweeping golden sunbeams shimmering gently across the mist. ${GUARDRAIL}`,
    `Dynamic primordial tempest tracking shot as crimson volcanic lightning flashes inside storm-tossed golden nebula clouds and swirling glacial vapor. ${GUARDRAIL}`,
    `Poetic slow idyllic pan across two glowing sacred silver and golden trees atop a misty emerald hill, luminous blossoms and golden leaves swaying gently in tranquil breeze. ${GUARDRAIL}`,
  ],
  "arda-corkboard-mystery": [
    "Slow measured tripod dolly push inside a sunlit tall silver-columned workshop. A fair-haired robed figure presents glowing rough uncut jewels to a master craftsman while dust motes drift slowly across shafts of light. Pure raw unedited camera footage.",
    "Macro close-up forge shot with slight steady handheld motion. Craftsman hands tilt a small crucible pouring white-hot molten gold into carved dark stone molds while glowing amber sparks rise gently.",
    "Measured low-angle push inside a volcanic cavern lit by rising orange magma glow. A tall dark blackened-armored smith swings a heavy hammer down onto a glowing plain gold band atop a rugged anvil.",
    "Intimate steady tripod close-up inside a candlelit stone chamber. A silver-haired lord in velvet robes recoils slowly as warm flickering firelight illuminates a glowing silver-and-sapphire ring held in his hand.",
  ],
  "arda-siege-cutaway": [
    "Smooth high-altitude helicopter aerial glide over mist-draped snow-capped jagged peaks revealing a white-marble walled citadel gleaming in a green circular valley below.",
    "Slow upward vertical crane tilt inside a wet narrow granite gorge looking up at colossal carved dark steel and silver fortress gates sealed tightly between sheer cliffs.",
    "Smooth tracking glide through cold morning mountain clouds alongside massive golden eagles soaring slowly over deep snowy alpine passes below.",
    "Atmospheric night wide shot with slow dolly zoom across dark snowy cliffs as glowing orange flames and smoke plumes pour downward toward a burning white marble citadel.",
  ],
  "arda-quiz-countdown": [
    "Slow brooding push-in across flooded obsidian flagstones toward a tall needle-sharp black stone tower beneath drifting storm clouds and light drizzle.",
    "Quiet steady lateral pan across a damp smoke-stained hillside village with round wooden doors, grey rain mist drifting slowly over wet slate roofs.",
    "Taut steady tripod medium shot in cold autumn mist. A tattered white-bearded old wizard stands beside a dark timber doorway as a gaunt trembling cloaked figure steps cautiously behind him.",
    "Poetic contemplative slow hold over misty rolling green hills at dawn as a pale translucent column of grey fog rises toward a sunlit horizon and disperses gently into warm morning wind.",
  ],
  "arda-stat-race-empire": [
    "Slow sweeping highland valley aerial pan across thousands of gleaming silver-armored medieval soldiers standing with tall fluttering banners facing distant smoking volcanic peaks.",
    "Smooth majestic aerial push across sunlit sapphire ocean waves alongside hundreds of massive ancient golden-sailed warships gliding steadily toward misty western shores.",
    "Dramatic high-speed stormy ocean wide shot as an immense foaming wall of black seawater surges forward toward towering coastal marble temples under flickering cloud lightning.",
    "Slow measured push across dark plains at twilight toward a soaring seven-tiered white stone fortress city built into a snowy mountain cliffside under distant red volcanic horizon glow.",
  ],
};

async function main() {
  const diag = await getWorkerDiagnostics(workerUrl);
  const isMlx = Boolean(diag.isAppleSilicon && (diag.mlxReady || diag.mlxEngines?.ltxMlxBin));
  const model = isMlx ? "dgrauet/ltx-2.3-mlx-q4" : "Lightricks/LTX-Video-0.9.7-distilled";
  const width = isMlx ? 768 : 896;
  const height = isMlx ? 448 : 512;
  console.log(`[Worker] ${workerUrl} | mlx=${isMlx} | model=${model} | ${width}x${height} @ 24fps`);

  const selected = styleArg === "all"
    ? Object.keys(STYLE_PROMPTS)
    : styleArg.split(",").map((s) => s.trim()).filter(Boolean);
  for (const sid of selected) {
    const prompts = STYLE_PROMPTS[sid];
    if (!prompts) throw new Error(`Unknown --style "${sid}"`);
    const clipsDir = path.join(EXP_ROOT, sid, "clips");
    fs.mkdirSync(clipsDir, { recursive: true });

    for (let i = 0; i < prompts.length; i++) {
      const beatNum = i + 1;
      const imgPath = path.join(ROOT, "explainer-styles", sid, "media", `beat${beatNum}.jpg`);
      if (!fs.existsSync(imgPath)) {
        throw new Error(`Missing keyframe plate: ${imgPath}`);
      }
      const outMp4 = path.join(clipsDir, `beat${beatNum}.mp4`);
      if (!force && fs.existsSync(outMp4) && fs.statSync(outMp4).size > 100_000) {
        console.log(`[SKIP] ${sid}/beat${beatNum}.mp4 already exists (${(fs.statSync(outMp4).size / 1024).toFixed(0)} KB)`);
        continue;
      }

      const kfB64 = fs.readFileSync(imgPath).toString("base64");
      const seed = 9100 + selected.indexOf(sid) * 100 + beatNum * 17 + seedOffset;
      console.log(`[RENDER I2V] ${sid} beat ${beatNum}/4 -> ${outMp4}`);
      const t0 = Date.now();
      const gpuSec = await renderRemoteBinary(
        workerUrl,
        "/render/video",
        {
          prompt: prompts[i],
          keyframeBase64: kfB64,
          mode: "i2v",
          model,
          durationSec: 4.5,
          width,
          height,
          fps: 24,
          steps: 8,
          seed,
          jobLabel: `Explainer v2 · ${sid} · Beat ${beatNum}/4`,
        },
        outMp4,
        900
      );
      const wall = ((Date.now() - t0) / 1000).toFixed(1);
      const mb = (fs.statSync(outMp4).size / 1048576).toFixed(2);
      console.log(`[DONE I2V] ${sid}/beat${beatNum}.mp4 (${mb} MB | gpuSec=${gpuSec ?? "?"}s | wall=${wall}s)`);
    }
  }
  console.log("=== ALL EXPLAINER CLIPS COMPLETE ===");
}

main().catch((err) => {
  console.error("FATAL generate_explainer_clips error:", err);
  process.exit(1);
});
