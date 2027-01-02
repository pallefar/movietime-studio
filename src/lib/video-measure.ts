import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getFfmpegBin, getFfprobeBin } from "./ffmpeg";
import { runTool } from "./local-tools";

/** What can be measured in a video file without an AI model. Anything that could not be measured is null. */
export interface VideoMeasure {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  hasAudio: boolean;
  loudnessLufs: number | null;
  tempoBpm: number | null;
  /** Start of every shot after the first, in seconds. */
  cuts: number[];
}

/** How much a frame has to differ from the one before it to count as a cut, 0 to 1. */
const CUT_SCORE = 0.18;
/** A cut stands out from the movement around it at least this much. */
const CUT_CONTRAST = 2.5;
/** Changes closer together than this are one cut, such as a white flash and the picture after it. */
const CUT_GAP_SEC = 0.2;

export function pickCuts(frames: Array<{ at: number; score: number }>, durationSec: number): number[] {
  const groups: Array<Array<{ at: number; score: number }>> = [];
  for (const f of frames) {
    if (f.score < CUT_SCORE) continue;
    const group = groups[groups.length - 1];
    if (group && f.at - group[0].at <= CUT_GAP_SEC) group.push(f);
    else groups.push([f]);
  }
  return groups.flatMap((group) => {
    const cut = group.reduce((a, b) => (b.score > a.score ? b : a));
    const around = frames
      .filter((f) => Math.abs(f.at - cut.at) <= 0.5 && Math.abs(f.at - cut.at) > 0.1)
      .map((f) => f.score)
      .sort((a, b) => a - b);
    const usual = around[Math.floor(around.length / 2)] ?? 0;
    const inside = cut.at >= 0.1 && durationSec - cut.at >= 0.1;
    return inside && cut.score >= usual * CUT_CONTRAST ? [Number(cut.at.toFixed(3))] : [];
  });
}

export async function findCuts(file: string, durationSec: number): Promise<number[]> {
  const res = await runTool(
    getFfmpegBin(),
    ["-v", "error", "-i", file, "-an", "-vf", "scale=320:320:flags=area:force_original_aspect_ratio=decrease,select='gte(scene,0)',metadata=print:key=lavfi.scene_score:file=-", "-f", "null", "-"],
    5 * 60_000
  );
  if (res.code !== 0) throw new Error("The cuts in this video could not be read");
  const frames = [...res.stdout.matchAll(/pts_time:([\d.]+)\s+lavfi\.scene_score=([\d.]+)/g)].map((m) => ({
    at: Number(m[1]),
    score: Number(m[2]),
  }));
  return pickCuts(frames, durationSec);
}

async function loudness(file: string): Promise<number | null> {
  const res = await runTool(getFfmpegBin(), ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=framelog=quiet", "-f", "null", "-"], 2 * 60_000);
  const found = [...res.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  const value = found ? Number(found[1]) : NaN;
  return value > -69 ? value : null;
}

const RATE = 11025;
const HOP = 128;

/** Beats per minute from how regularly the sound gets louder, or null when no steady beat stands out. */
export function tempoOf(bands: Float32Array[]): number | null {
  const step = RATE / HOP;
  const size = Math.floor(bands[0].length / HOP);
  if (size < step * 4) return null;
  const onset = new Float64Array(size);
  for (const band of bands) {
    const rises = new Float64Array(size);
    let before = 0;
    let sum = 0;
    for (let i = 0; i < size; i++) {
      let energy = 0;
      for (let k = i * HOP; k < (i + 1) * HOP; k++) energy += band[k] * band[k];
      const level = Math.log1p((1000 * energy) / HOP);
      rises[i] = i === 0 ? 0 : Math.max(0, level - before);
      before = level;
      sum += rises[i];
    }
    // A beat is never on exactly the same frame twice, so let each one count for its neighbours too.
    const at = (i: number) => rises[i] ?? 0;
    for (let i = 0; i < size; i++) {
      if (sum > 0) onset[i] += (at(i - 2) + 2 * at(i - 1) + 3 * at(i) + 2 * at(i + 1) + at(i + 2)) / sum;
    }
  }
  const mean = onset.reduce((a, b) => a + b, 0) / size;
  for (let i = 0; i < size; i++) onset[i] -= mean;
  const match = (lag: number) => {
    const low = Math.floor(lag);
    const part = lag - low;
    let total = 0;
    for (let i = 0; i + low + 1 < size; i++) total += onset[i] * (onset[i + low] * (1 - part) + onset[i + low + 1] * part);
    return total / (size - low - 1);
  };
  const whole = match(0);
  if (whole <= 0) return null;
  let best = { bpm: 0, score: -Infinity, strength: 0 };
  for (let bpm = 60; bpm <= 190; bpm += 0.25) {
    const beat = (60 / bpm) * step;
    if (beat * 4 > size / 2) continue;
    const strength = (match(beat) + match(beat * 2) + match(beat * 4)) / 3 / whole;
    // People tap along at around 120 a minute, which settles half time against double time.
    const score = strength * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    if (score > best.score) best = { bpm, score, strength };
  }
  return best.strength >= 0.12 ? Math.round(best.bpm) : null;
}

async function tempo(file: string): Promise<number | null> {
  const split = "[0:a:0]aformat=channel_layouts=mono,aresample=11025,asplit=2[a][b];[a]lowpass=f=160[low];[b]highpass=f=2500[high];[low][high]join=inputs=2:channel_layout=stereo:map=0.0-FL|1.0-FR[out]";
  const pcm = await new Promise<Buffer | null>((resolve) => {
    execFile(
      getFfmpegBin(),
      ["-v", "error", "-t", "120", "-i", file, "-filter_complex", split, "-map", "[out]", "-f", "s16le", "-"],
      { encoding: "buffer", maxBuffer: 32 * 1024 * 1024, timeout: 60_000 },
      (err, stdout) => resolve(err ? null : stdout)
    );
  });
  if (!pcm) return null;
  const count = Math.floor(pcm.length / 4);
  const bands = [new Float32Array(count), new Float32Array(count)];
  for (let i = 0; i < count; i++) {
    bands[0][i] = pcm.readInt16LE(i * 4) / 32768;
    bands[1][i] = pcm.readInt16LE(i * 4 + 2) / 32768;
  }
  return tempoOf(bands);
}

interface ProbeStream {
  codec_type?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  duration?: string;
  side_data_list?: Array<{ rotation?: number }>;
}

export async function readShape(file: string): Promise<Omit<VideoMeasure, "loudnessLufs" | "tempoBpm" | "cuts">> {
  const res = await runTool(getFfprobeBin(), ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], 30_000);
  const data = (res.code === 0 ? JSON.parse(res.stdout) : {}) as { streams?: ProbeStream[]; format?: { duration?: string } };
  const video = data.streams?.find((s) => s.codec_type === "video");
  const durationSec = Number(video?.duration || data.format?.duration || 0);
  if (!video?.width || !video.height || !(durationSec > 0)) throw new Error("This file could not be read as a video");
  // Phones save an upright video lying on its side, with a note to turn it.
  const turned = Math.abs(video.side_data_list?.find((d) => d.rotation)?.rotation ?? 0) % 180 === 90;
  const [n, d] = (video.avg_frame_rate || "0/1").split("/").map(Number);
  return {
    width: turned ? video.height : video.width,
    height: turned ? video.width : video.height,
    fps: d ? Number((n / d).toFixed(2)) : 0,
    durationSec: Number(durationSec.toFixed(2)),
    hasAudio: Boolean(data.streams?.some((s) => s.codec_type === "audio")),
  };
}

export async function measureVideo(file: string): Promise<VideoMeasure> {
  const shape = await readShape(file);
  const [cuts, loudnessLufs, tempoBpm] = await Promise.all([
    findCuts(file, shape.durationSec),
    shape.hasAudio ? loudness(file) : null,
    shape.hasAudio ? tempo(file) : null,
  ]);
  return { ...shape, cuts, loudnessLufs, tempoBpm };
}

/** Start, middle and end of one shot, side by side. */
export async function shotStrip(file: string, start: number, end: number, out: string): Promise<void> {
  const edge = Math.min(0.08, (end - start) / 4);
  const times = [start + edge, (start + end) / 2, end - edge];
  const graph = `${times.map((_, i) => `[${i}:v]scale=-2:360,setsar=1[s${i}]`).join(";")};[s0][s1][s2]hstack=inputs=3`;
  const res = await runTool(
    getFfmpegBin(),
    ["-v", "error", "-y", ...times.flatMap((t) => ["-ss", t.toFixed(3), "-i", file]), "-filter_complex", graph, "-frames:v", "1", "-q:v", "3", out],
    60_000
  );
  if (res.code !== 0 || !fs.existsSync(out)) throw new Error("The stills could not be made from this video");
}

/** Puts strips of the same size under each other, so an AI model needs to open fewer pictures. */
export async function stackStrips(strips: string[], out: string): Promise<void> {
  if (strips.length === 1) return fs.copyFileSync(strips[0], out);
  const res = await runTool(
    getFfmpegBin(),
    ["-v", "error", "-y", ...strips.flatMap((s) => ["-i", s]), "-filter_complex", `vstack=inputs=${strips.length}`, "-frames:v", "1", "-q:v", "3", path.resolve(out)],
    60_000
  );
  if (res.code !== 0) throw new Error("The stills could not be joined");
}
