#!/usr/bin/env node
/**
 * Render Chronicles of Arda custom pure-code explainers using doorlessai/explainer-video
 * + Edge Neural TTS word-synced captions + Studio -14 LUFS orchestral sidechain mastering
 * + automated dual-aspect readcheck & Pre-Upload QA Gate.
 *
 * Usage:
 *   node scripts/render_arda_explainer.mjs --style all --aspect 9:16
 *   node scripts/render_arda_explainer.mjs --style arda-war-map-3d --aspect 16:9 --voice en-GB-RyanNeural
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ENGINE_ROOT = path.join(ROOT, "local_engines", "explainer-video");
const PY_BIN = path.join(ROOT, "local_engines", "kokoro-venv", "bin", "python3");
const FFMPEG_BIN = path.join(ROOT, "node_modules", "ffmpeg-static", "ffmpeg");

// Ensure python3 (with numpy/PIL) & ffmpeg-static are first on PATH for explainer-video internals
process.env.PATH = `${path.join(ROOT, "local_engines", "kokoro-venv", "bin")}:${path.join(ENGINE_ROOT, ".bin")}:${process.env.PATH || ""}`;

const ALL_STYLES = [
  { id: "arda-war-map-3d", preset: "battle_wind", title: "How Morgoth Broke the 400-Year Siege of Angband" },
  { id: "arda-noir-dossier", preset: "valinor_harp", title: "Why Sauron Never Found the Two Blue Wizards" },
  { id: "arda-cosmic-scale", preset: "battle_wind", title: "How Big Was Ancalagon Compared to Smaug?" },
  { id: "arda-storybook-cutout", preset: "valinor_harp", title: "How One Song Created Middle-earth (Ainulindalë)" },
];

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}

const styleArg = getArg("style", "all");
const aspectArg = getArg("aspect", "9:16");
const voice = getArg("voice", "en-GB-RyanNeural");
const fps = Number(getArg("fps", "30"));
const outDir = path.resolve(
  getArg("out-dir", path.join(ROOT, "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/explainer_experiments"))
);

function cleanNetEnv() {
  const env = { ...process.env };
  for (const k of [
    "HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy",
    "ALL_PROXY", "all_proxy", "SSL_CERT_FILE", "REQUESTS_CA_BUNDLE",
    "CURL_CA_BUNDLE", "AWS_CA_BUNDLE", "NODE_EXTRA_CA_CERTS",
  ]) {
    delete env[k];
  }
  return env;
}

function synthesizeAndMasterAudio(styleCfg, styleDir, workDir) {
  const narTxt = path.join(styleDir, "narration.txt");
  if (!fs.existsSync(narTxt)) throw new Error(`Missing narration.txt: ${narTxt}`);
  const captionsJson = path.join(styleDir, "captions.json");
  const rawWav = path.join(workDir, `${styleCfg.id}_narration_raw.wav`);
  const scoreWav = path.join(workDir, `${styleCfg.id}_score.wav`);
  const masteredWav = path.join(workDir, `${styleCfg.id}_master.wav`);
  const srtPath = path.join(workDir, `${styleCfg.id}.srt`);

  const pyHelper = `
import asyncio, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "scripts"))})
import cinema_audio_master as cam

nar_text = Path(${JSON.stringify(narTxt)}).read_text(encoding="utf-8").strip()
captions_json = Path(${JSON.stringify(captionsJson)})
raw_wav = ${JSON.stringify(rawWav)}
score_wav = ${JSON.stringify(scoreWav)}
master_wav = ${JSON.stringify(masteredWav)}
srt_path = Path(${JSON.stringify(srtPath)})
voice = ${JSON.stringify(voice)}
preset = ${JSON.stringify(styleCfg.preset)}
ffmpeg_bin = ${JSON.stringify(FFMPEG_BIN)}

def probe_dur_ffmpeg(wav_path: str) -> float:
    res = subprocess.run([ffmpeg_bin, "-i", wav_path], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    m = re.search(r"Duration:\\s*(\\d+):(\\d+):([\\d.]+)", res.stderr or "")
    if m:
        return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    return 28.0

def fmt_srt(t: float) -> str:
    ms = max(0, int(round(t * 1000)))
    h, r = divmod(ms, 3600000)
    m, r = divmod(r, 60000)
    s, ms = divmod(r, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

def group_words(words, max_words=8):
    cues, buf = [], []
    for w in words:
        buf.append(w)
        punct = w["text"].endswith((".", "!", "?", ",", ";", ":", "—"))
        if len(buf) >= max_words or (punct and len(buf) >= 4):
            cues.append({
                "start": round(buf[0]["start"], 3),
                "end": round(max(buf[-1]["end"], buf[0]["start"] + 0.55), 3),
                "text": " ".join(x["text"] for x in buf),
            })
            buf.clear()
    if buf:
        cues.append({
            "start": round(buf[0]["start"], 3),
            "end": round(max(buf[-1]["end"], buf[0]["start"] + 0.55), 3),
            "text": " ".join(x["text"] for x in buf),
        })
    return cues

async def run_edge():
    import edge_tts
    tmp_mp3 = raw_wav + ".tmp.mp3"
    comm = edge_tts.Communicate(nar_text, voice=voice, rate="+2%", boundary="WordBoundary")
    words = []
    with open(tmp_mp3, "wb") as f:
        async for ch in comm.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                st_s = ch["offset"] / 10_000_000.0
                dur_s = ch["duration"] / 10_000_000.0
                words.append({"text": ch["text"], "start": st_s, "end": st_s + dur_s})
    # Pad 0.35s tail silence for clean chapter transition
    subprocess.run([ffmpeg_bin, "-y", "-v", "error", "-i", tmp_mp3, "-af", "apad=pad_dur=0.6", "-ar", "48000", "-ac", "2", raw_wav], check=True)
    if os.path.exists(tmp_mp3):
        os.remove(tmp_mp3)
    return words

words = []
try:
    words = asyncio.run(run_edge())
except Exception as e:
    print(f"[TTS-WARN] edge_tts failed ({e}), using offline say fallback", file=sys.stderr)
    tmp_aiff = raw_wav + ".aiff"
    subprocess.run(["say", "-v", "Daniel", "-o", tmp_aiff, nar_text], check=True)
    subprocess.run([ffmpeg_bin, "-y", "-v", "error", "-i", tmp_aiff, "-af", "apad=pad_dur=0.6", "-ar", "48000", "-ac", "2", raw_wav], check=True)
    if os.path.exists(tmp_aiff):
        os.remove(tmp_aiff)

dur = probe_dur_ffmpeg(raw_wav)
cues = group_words(words, max_words=8)
if not cues:
    parts = [s.strip() for s in re.split(r"[.!?]+", nar_text) if s.strip()]
    tot = sum(len(x) for x in parts) or 1
    cur = 0.08
    for p in parts:
        sd = (dur - 0.5) * (len(p) / tot)
        cues.append({"start": round(cur, 3), "end": round(cur + sd, 3), "text": p})
        cur += sd

# Normalize cue timings cleanly inside [0, dur]
if cues:
    cues[-1]["end"] = round(max(cues[-1]["end"], dur - 0.15), 3)

captions_json.write_text(json.dumps({"duration": round(dur, 2), "voice": voice, "cues": cues}, indent=2), encoding="utf-8")
srt_lines = []
for idx, c in enumerate(cues, 1):
    srt_lines.append(f"{idx}\\n{fmt_srt(c['start'])} --> {fmt_srt(c['end'])}\\n{c['text']}\\n")
srt_path.write_text("\\n".join(srt_lines), encoding="utf-8")

# Generate orchestral bed + -14 LUFS sidechain master
cam.generate_foley_bed(preset, max(dur + 0.5, 4.0), score_wav)
cam.master_cinema_audio(raw_wav, score_wav, None, master_wav)
print(json.dumps({"durationSec": round(dur, 2), "cueCount": len(cues), "masterWav": master_wav}))
`;

  const out = execFileSync(PY_BIN, ["-c", pyHelper], { encoding: "utf8", env: cleanNetEnv() });
  const info = JSON.parse(out.trim().split("\n").pop());
  return { ...info, captionsJson, srtPath, masteredWav };
}

async function main() {
  const { runReadcheck } = await import(pathToFileURL(path.join(ENGINE_ROOT, "core/render/readcheck.mjs")).href);
  const { renderExplainer } = await import(pathToFileURL(path.join(ENGINE_ROOT, "core/render/render-video.mjs")).href);

  const selected = styleArg === "all" ? ALL_STYLES : ALL_STYLES.filter((s) => s.id === styleArg);
  if (!selected.length) {
    console.error(`Unknown --style "${styleArg}". Valid: all, ${ALL_STYLES.map((s) => s.id).join(", ")}`);
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const results = [];

  for (const sc of selected) {
    const styleDir = path.join(ROOT, "explainer-styles", sc.id);
    const workDir = path.join(outDir, sc.id);
    fs.mkdirSync(workDir, { recursive: true });

    console.log(`\n=== [${sc.id}] Synthesizing Voice + -14 LUFS Orchestral Bed ===`);
    const t0 = Date.now();
    const audioInfo = synthesizeAndMasterAudio(sc, styleDir, workDir);
    const targetUrl = `explainer-styles/${sc.id}/index.html?dur=${audioInfo.durationSec}&captions=1`;

    console.log(`[${sc.id}] Running dual-aspect readcheck (9:16 + 16:9) at dur=${audioInfo.durationSec}s...`);
    const rc = await runReadcheck({ target: targetUrl, aspects: ["9:16", "16:9"] });
    if (!rc.passed) {
      console.error(`[READCHECK FAILED] ${sc.id}:`, JSON.stringify(rc, null, 2));
      process.exit(1);
    }

    const aspectsToRender = aspectArg === "both" ? ["9:16", "16:9"] : [aspectArg];
    for (const asp of aspectsToRender) {
      const tag = asp === "9:16" ? "shorts_9x16" : "landscape_16x9";
      const outMp4 = path.join(workDir, `${sc.id}_${tag}.mp4`);
      const outPoster = path.join(workDir, `${sc.id}_${tag}_poster.webp`);
      console.log(`[${sc.id}] Rendering ${asp} MP4 (${fps} fps, ${audioInfo.durationSec}s) -> ${outMp4}`);
      await renderExplainer({
        target: targetUrl,
        aspect: asp,
        fps,
        duration: audioInfo.durationSec,
        outMp4,
        outPoster,
        audioPath: audioInfo.masteredWav,
      });

      // Also capture opposite-aspect poster cleanly if only rendering 9:16
      let poster16x9 = outPoster;
      if (asp === "9:16") {
        poster16x9 = path.join(workDir, `${sc.id}_16x9_poster.webp`);
        await renderExplainer({
          target: targetUrl,
          aspect: "16:9",
          fps,
          outPoster: poster16x9,
          posterTime: Number((audioInfo.durationSec * 0.42).toFixed(2)),
        });
      }

      // Run Pre-Upload QA Gate & extract filmstrip contact sheet
      const qaOut = execFileSync(
        PY_BIN,
        [path.join(ROOT, "scripts/video_preupload_qa_gate.py"), "--check", outMp4],
        { encoding: "utf8" }
      );
      const qaJson = JSON.parse(qaOut);
      const elapsedSec = Number(((Date.now() - t0) / 1000).toFixed(1));

      const report = {
        styleId: sc.id,
        title: sc.title,
        aspect: asp,
        preset: sc.preset,
        voice,
        durationSec: audioInfo.durationSec,
        renderSec: elapsedSec,
        mp4Path: outMp4,
        srtPath: audioInfo.srtPath,
        posterPath: outPoster,
        poster16x9Path: poster16x9,
        readcheckPassed: rc.passed,
        qaPassed: qaJson.qaPassed,
        meta: qaJson.meta,
        filmstripPath: qaJson.filmstripPath,
      };
      fs.writeFileSync(path.join(workDir, `render_report_${tag}.json`), JSON.stringify(report, null, 2));
      results.push(report);
      console.log(
        `[DONE ${sc.id} ${asp}] renderSec=${elapsedSec}s | size=${qaJson.meta?.sizeMb} MB | meanVol=${qaJson.meta?.meanVolumeDb} dB | qaPassed=${qaJson.qaPassed}`
      );
    }
  }

  console.log("\n=== ARDA EXPLAINER RENDER SUMMARY ===");
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error("FATAL render_arda_explainer error:", err);
  process.exit(1);
});
