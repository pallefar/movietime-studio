import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { identifier } from "./director";
import { DATA_ROOT } from "./paths";
import type { AspectRatio } from "./types";

export const loraFilename = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\.safetensors$/);
const registryEntry = z.object({
  id: identifier,
  name: z.string().max(160),
  url: z.string().url(),
});
const capability = z.object({
  model: z.string().min(1).max(160),
  engine: z.enum(["mlx", "sd-cli", "diffusers"]),
  ready: z.boolean(),
  imageToVideo: z.boolean(),
  reason: z.string().optional(),
  loras: z.array(z.string()).default([]),
});

async function registry() {
  const entries = await fs
    .readFile(path.join(DATA_ROOT, "gpu_workers.json"), "utf8")
    .then((text) => z.array(z.unknown()).parse(JSON.parse(text)))
    .catch(() => []);
  // No discovery or client-supplied addresses, and no credentials in URLs.
  return entries.flatMap((row) => {
    const entry = registryEntry.safeParse(row);
    if (!entry.success) return [];
    const url = new URL(entry.data.url);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return [];
    return [{ ...entry.data, url: url.href.replace(/\/+$/, "") }];
  });
}

type Worker = z.infer<typeof registryEntry>;

async function inspect(worker: Worker) {
  const status = {
    workerId: worker.id,
    name: worker.name,
    provider: "companion" as const,
    model: "",
    ready: false,
    reason: "",
    engine: "",
    loras: [] as string[],
    castLimit: 0,
    durationRule: "Companion rounds to the engine’s supported frame count.",
  };
  try {
    const response = await fetch(worker.url + "/health", {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (!response.ok) throw Error();
    const health = await response.json();
    if (health.ok !== true) throw Error();
    const info = capability.safeParse(health.directorVideo);
    if (!info.success) {
      status.reason = "Update Companion to enable Director image-to-video.";
      return status;
    }
    const { model, engine, ready, imageToVideo, loras, reason } = info.data;
    status.model = model;
    status.engine = engine;
    if (engine === "sd-cli")
      status.durationRule = "MiniMax H3 supports up to 124 frames at 24 fps.";
    else if (/wan/i.test(model))
      status.durationRule = "Wan supports up to 81 frames at 16 fps.";
    else if (/cogvideo/i.test(model))
      status.durationRule = "CogVideoX supports up to 49 frames at 8 fps.";
    if (health.paused || health.busy)
      status.reason = "Companion is paused or busy.";
    else if (!imageToVideo || !ready)
      status.reason =
        reason || "Select a ready image-to-video model on Companion.";
    else {
      status.ready = true;
      if (engine === "diffusers")
        status.loras = loras.filter(
          (name) => loraFilename.safeParse(name).success,
        );
    }
  } catch {
    status.reason =
      "Companion is unreachable. Check Fleet and the worker connection.";
  }
  return status;
}

export async function companionStatuses() {
  return Promise.all((await registry()).map(inspect));
}

export async function selectedCompanion(id: string) {
  const entry = (await registry()).find((worker) => worker.id === id);
  if (!entry) return null;
  return { url: entry.url, status: await inspect(entry) };
}

type Companion = NonNullable<Awaited<ReturnType<typeof selectedCompanion>>>;
export async function renderCompanion(
  worker: Companion,
  opts: {
    aspect: AspectRatio;
    frame: string;
    prompt: string;
    durationSec: number;
    lora?: string;
    output: string;
  },
) {
  const { model, engine } = worker.status;
  const [width, height] =
    opts.aspect === "9:16"
      ? [448, 800]
      : opts.aspect === "2.39:1"
        ? [768, 320]
        : [800, 448];
  const body = JSON.stringify({
    director: true,
    mode: "i2v",
    model,
    prompt: opts.prompt,
    lora: opts.lora,
    keyframeBase64: await fs.readFile(opts.frame, "base64"),
    durationSec: opts.durationSec,
    width,
    height,
    fps: /cogvideo/i.test(model) ? 8 : /wan/i.test(model) ? 16 : 24,
    steps: engine === "sd-cli" || /distilled/i.test(model) ? 8 : 20,
    jobLabel: "Director 3D shot",
    syncTarget: "Local Studio",
  });
  // Large models can denoise longer than fetch's default response-header timeout.
  // Keep the request on the approved host and stream the result directly to disk.
  const client = worker.url.startsWith("https:") ? https : http;
  const response = await new Promise<http.IncomingMessage>(
    (resolve, reject) => {
      const request = client.request(
        worker.url + "/render/video",
        {
          method: "POST",
          signal: AbortSignal.timeout(60 * 60 * 1000),
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body),
          },
        },
        resolve,
      );
      request.on("error", reject);
      request.end(body);
    },
  );
  if (
    response.statusCode !== 200 ||
    response.headers["content-type"]?.split(";")[0] !== "video/mp4"
  ) {
    response.destroy();
    throw Error("Companion did not return an MP4.");
  }
  let size = 0;
  const limit = new Transform({
    transform(chunk, _encoding, done) {
      size += chunk.length;
      if (size > 512 * 1024 * 1024)
        return done(Error("Companion video too large."));
      done(null, chunk);
    },
  });
  await pipeline(
    response,
    limit,
    createWriteStream(opts.output, { flags: "wx" }),
  );
  const file = await fs.open(opts.output, "r");
  try {
    const { buffer } = await file.read(Buffer.alloc(12), 0, 12, 0);
    if (buffer.toString("ascii", 4, 8) !== "ftyp") throw Error("Invalid MP4.");
  } finally {
    await file.close();
  }
}
