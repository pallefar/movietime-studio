import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getFfmpegBin, probeMedia } from "./ffmpeg";
import { runTool } from "./local-tools";

const CACHE = path.join(os.tmpdir(), "shot-lab-stills");

/** Evenly spaced stills from a video, first and last included, side by side in one JPEG. */
export async function stillStrip(video: string, count: number): Promise<Buffer> {
  const stamp = fs.statSync(video).mtimeMs;
  const key = createHash("sha1").update(`${video}|${stamp}|${count}`).digest("hex");
  const saved = path.join(CACHE, `${key}.jpg`);
  if (fs.existsSync(saved)) return fs.readFileSync(saved);

  fs.mkdirSync(CACHE, { recursive: true });
  const last = Math.max(0, (await probeMedia(video)).durationSec - 0.1);
  const inputs = Array.from({ length: count }, (_, i) => ["-ss", ((last * i) / Math.max(1, count - 1)).toFixed(3), "-i", video]).flat();
  const scaled = Array.from({ length: count }, (_, i) => `[${i}:v]scale=-2:420,setsar=1[s${i}]`);
  const joined = `;${Array.from({ length: count }, (_, i) => `[s${i}]`).join("")}hstack=inputs=${count}`;
  const graph = count > 1 ? scaled.join(";") + joined : "scale=-2:1024,setsar=1";
  const tmp = path.join(CACHE, `${key}.${crypto.randomUUID()}.jpg`);
  const res = await runTool(getFfmpegBin(), ["-v", "error", "-y", ...inputs, "-filter_complex", graph, "-frames:v", "1", "-q:v", "3", tmp], 60_000);
  if (res.code !== 0 || !fs.existsSync(tmp)) throw new Error("The stills could not be made from this video");
  fs.renameSync(tmp, saved);
  return fs.readFileSync(saved);
}

export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Cuts a part out of a picture. The box is given in shares of the picture, 0 to 1. */
export async function cropPicture(from: string, to: string, box: CropBox): Promise<void> {
  const crop = `crop=iw*${box.w}:ih*${box.h}:iw*${box.x}:ih*${box.y}`;
  const size = "scale=1024:1024:force_original_aspect_ratio=decrease:flags=lanczos,setsar=1";
  const res = await runTool(getFfmpegBin(), ["-v", "error", "-y", "-i", from, "-vf", `${crop},${size}`, "-frames:v", "1", to], 60_000);
  if (res.code !== 0) throw new Error("That part of the picture could not be cut out");
}
