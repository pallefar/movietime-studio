import fs from "node:fs";
import path from "node:path";
import type { StudioSettings } from "../types";
import type { MediaGenResult, VideoGenRequest } from "./types";

function fileToDataUri(absPath: string): string {
  const ext = path.extname(absPath).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
      ? "image/webp"
      : "image/jpeg";
  const b64 = fs.readFileSync(absPath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

/**
 * Generates moving-character video + native dialogue/stereo audio via
 * MiniMax H3 / Hailuo Cloud API (`POST /v1/video_generation`), automatically
 * conditioning on our locked 65mm character portrait / start keyframe.
 */
export async function minimaxH3GenerateVideo(
  settings: StudioSettings,
  req: VideoGenRequest
): Promise<MediaGenResult> {
  const cfg = settings.minimax;
  const apiKey = cfg?.apiKey?.trim() || process.env.MINIMAX_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "MiniMax H3 API key is not configured. Add it under MCP & Models -> MiniMax H3 Cloud API."
    );
  }

  const baseUrl = (cfg?.baseUrl?.trim() || "https://api.minimax.io").replace(
    /\/+$/,
    ""
  );
  const model = cfg?.videoModel?.trim() || "MiniMax-H3";
  const resolution = cfg?.resolution || "768P";
  const duration = req.durationSec >= 8 ? 10 : 6;

  // Pick best raster reference frame (keyframe[0] -> storyboard -> character/location 65mm plate)
  const seedImg =
    (req.keyframeImageAbsPaths || []).find(
      (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
    ) ||
    (req.storyboardImageAbsPath &&
    fs.existsSync(req.storyboardImageAbsPath) &&
    /\.(jpe?g|png|webp)$/i.test(req.storyboardImageAbsPath)
      ? req.storyboardImageAbsPath
      : undefined) ||
    (req.referenceImageAbsPaths || []).find(
      (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
    );

  const payload: Record<string, unknown> = {
    model,
    prompt: req.prompt.slice(0, 2000),
    duration,
    resolution,
  };
  if (seedImg) {
    payload.first_frame_image = fileToDataUri(seedImg);
  }

  const submitRes = await fetch(`${baseUrl}/v1/video_generation`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const submitData = (await submitRes.json()) as {
    task_id?: string;
    base_resp?: { status_code?: number; status_msg?: string };
  };
  if (!submitRes.ok || !submitData.task_id) {
    throw new Error(
      `MiniMax H3 submission failed: ${
        submitData.base_resp?.status_msg || submitRes.statusText
      }`
    );
  }

  // Poll until Success / Fail (up to 10 minutes)
  let fileId = "";
  let directUrl = "";
  for (let attempt = 0; attempt < 90; attempt++) {
    await new Promise((r) => setTimeout(r, 6000));
    const qRes = await fetch(
      `${baseUrl}/v1/query/video_generation?task_id=${encodeURIComponent(
        submitData.task_id
      )}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    const qData = (await qRes.json()) as {
      status?: string;
      file_id?: string;
      video_url?: string;
      base_resp?: { status_msg?: string };
    };
    const st = (qData.status || "").toLowerCase();
    if (st === "success" || st === "completed") {
      fileId = qData.file_id || "";
      directUrl = qData.video_url || "";
      break;
    }
    if (st === "fail" || st === "failed") {
      throw new Error(
        `MiniMax H3 generation failed: ${qData.base_resp?.status_msg || "Unknown error"}`
      );
    }
  }

  let downloadUrl = directUrl;
  if (!downloadUrl && fileId) {
    const fRes = await fetch(
      `${baseUrl}/v1/files/retrieve?file_id=${encodeURIComponent(fileId)}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    const fData = (await fRes.json()) as {
      file?: { download_url?: string };
    };
    downloadUrl = fData.file?.download_url || "";
  }

  if (!downloadUrl) {
    throw new Error("MiniMax H3 finished without returning a downloadable video URL.");
  }

  const videoBin = await fetch(downloadUrl);
  if (!videoBin.ok) {
    throw new Error(`Failed to download MiniMax H3 video: HTTP ${videoBin.status}`);
  }
  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });
  const buf = Buffer.from(await videoBin.arrayBuffer());
  fs.writeFileSync(req.outputAbsPath, buf);

  return {
    absPath: req.outputAbsPath,
    providerUsed: `minimax_h3:${model}`,
    durationSec: duration,
  };
}
