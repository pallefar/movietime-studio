import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { listCharacters } from "./db";
import { identifier, type DirectorShot, type Take } from "./director";
import { motionGuide } from "./director-motion";
import { directorDB } from "./director-server";
import {
  loraFilename,
  renderCompanion,
  selectedCompanion,
} from "./director-companion";
import { getFfmpegBin, probeMedia } from "./ffmpeg";
import { DATA_ROOT, PROJECTS_ROOT, toRelativeMediaPath } from "./paths";
import { routeVideoGeneration } from "./providers/router";
import {
  composeDirectorPrompt,
  estimateVivixShotCost,
  isHeavyActionShot,
} from "./providers/vivix-provider";
import type { Project, Shot, StudioSettings } from "./types";

const jpegPrefix = "data:image/jpeg;base64,";
export const submission = z
  .object({
    confirm: z.literal(true),
    provider: z.enum(["gemini", "minimax_h3", "vivix_w1", "companion"]),
    workerId: identifier.optional(),
    lora: loraFilename.optional(),
    adult: z.boolean().optional(),
    adultsConfirmed: z.boolean().optional(),
    model: z.string().min(1).max(160),
    shotId: identifier,
    prompt: z.string().trim().min(1).max(2000),
    cameraMove: z.string().trim().min(1).max(80).optional(),
    durationSec: z.number().min(1).max(30).optional(),
    castIds: z.array(identifier).max(4).default([]),
    motionTakeId: z.string().uuid().optional(),
    frame: z.string().max(6_000_000).startsWith(jpegPrefix).optional(),
  })
  .strict()
  .refine((input) => !!input.frame || !!input.motionTakeId)
  .refine((input) => input.adult !== true || input.adultsConfirmed === true)
  .refine((input) =>
    input.provider === "companion"
      ? !!input.workerId
      : !input.workerId && !input.lora,
  );

type Submission = z.infer<typeof submission>;

export class TakeError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

// Configuration checks only. Opening a scene never contacts a generation provider.
export function videoStatus(settings: StudioSettings) {
  const provider = settings.capabilityMap.video.provider;
  let model = "";
  let keyPresent = false;
  let durationRule = "";
  let castLimit = 0;
  switch (provider) {
    case "gemini":
      model = settings.gemini.videoModel || "veo-3.0-generate-001";
      keyPresent = !!(
        settings.gemini.apiKey || process.env.GEMINI_API_KEY
      )?.trim();
      durationRule = "Gemini sets the clip length.";
      break;
    case "minimax_h3":
      model = settings.minimax?.videoModel.trim() || "MiniMax-H3";
      keyPresent = !!(
        settings.minimax?.apiKey.trim() || process.env.MINIMAX_API_KEY?.trim()
      );
      durationRule =
        "MiniMax generates 6 seconds, or 10 for shots of at least 8 seconds.";
      break;
    case "vivix_w1":
      model = settings.vivix?.videoModel || "vivix-w1.2";
      keyPresent = !!(
        settings.vivix?.apiKey || process.env.VIVIX_API_KEY
      )?.trim();
      durationRule =
        "Vivix bills at least 5 seconds and may split long shots into multiple segments.";
      castLimit = 4;
      break;
  }
  const reason = !model
    ? "Choose Gemini, MiniMax H3 or Vivix W1 as the video provider in MCP & Models."
    : !keyPresent
      ? "Configure the selected video provider’s API key in MCP & Models."
      : "";
  return { provider, model, ready: !reason, reason, castLimit, durationRule };
}

async function castReferences(projectId: string, ids: string[]) {
  if (!ids.length) return [];
  const cast = await listCharacters(projectId);
  const root = path.join(PROJECTS_ROOT, projectId) + path.sep;
  return Promise.all(
    ids.map(async (id) => {
      const refs = cast.find((c) => c.id === id)?.referenceImages;
      const rel = refs?.front || refs?.threeQuarter;
      const file = rel && path.resolve(DATA_ROOT, rel);
      if (
        !file ||
        !file.startsWith(root) ||
        !/\.(jpe?g|png|webp)$/i.test(file) ||
        (await fs.realpath(file).catch(() => null)) !== file ||
        !(await fs.stat(file)).isFile()
      ) {
        throw new TakeError(
          "A selected cast member needs a project portrait in JPEG, PNG or WebP format.",
        );
      }
      return file;
    }),
  );
}

async function guideFile(relative: string) {
  const file = path.resolve(DATA_ROOT, relative);
  const stat = await fs.lstat(file).catch(() => null);
  if (!stat?.isFile() || !stat.size || (await fs.realpath(file).catch(() => null)) !== file) {
    throw new TakeError("A motion reference file is missing or invalid. Reload this shot.");
  }
  return file;
}

export async function motionReference(
  projectId: string,
  shot: Shot,
  review: DirectorShot["review"],
  takeId: string,
) {
  const db = await directorDB();
  const { rows } = await db.query<{ take: Take }>(
    "SELECT take FROM director_takes WHERE id=$1 AND project_id=$2 AND episode_id=$3",
    [takeId, projectId, shot.episodeId],
  );
  const take = rows[0]?.take;
  const guide = shot.projectId === projectId && take?.id === takeId
    ? motionGuide(shot, review, take)
    : undefined;
  if (!guide) {
    throw new TakeError("Select the reviewed C++ clip or a single-shot Blender preview for this shot.");
  }
  const file = await guideFile(guide.video);
  const poster = guide.kind === "cpp" ? await guideFile(guide.poster) : undefined;
  const media = await probeMedia(file, "mov").catch(() => null);
  if (
    !media?.hasVideo || !Number.isFinite(media.durationSec) || media.durationSec <= 0 ||
    (guide.kind === "cpp" && media.hasAudio) ||
    Math.abs(media.durationSec - guide.take.duration) > (guide.kind === "cpp" ? 1 / 24 : 0.12)
  ) {
    throw new TakeError("The motion clip changed or is incomplete. Check the saved render.");
  }
  return { file, poster, durationSec: Math.min(media.durationSec, 14.5) };
}

async function saveFrame(bytes: Buffer, target: string) {
  if (
    bytes.length < 4 ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  ) {
    throw new TakeError("Capture a JPEG frame from the 3D camera.");
  }
  await fs.writeFile(target, bytes, { flag: "wx" });
  // Force the JPEG demuxer. Never let a user-supplied payload select a playlist or network input.
  try {
    await promisify(execFile)(
      getFfmpegBin(),
      [
        "-v",
        "error",
        "-xerror",
        "-nostdin",
        "-max_pixels",
        "16777216",
        "-f",
        "mjpeg",
        "-i",
        target,
        "-frames:v",
        "1",
        "-f",
        "null",
        "-",
      ],
      { timeout: 15000 },
    );
  } catch {
    throw new TakeError(
      "Unable to decode the JPEG frame. Check FFmpeg and capture a fresh frame.",
    );
  }
}

export async function generateTake(
  project: Project,
  shot: Shot,
  settings: StudioSettings,
  input: Submission,
  review?: DirectorShot["review"],
) {
  const companion =
    input.provider === "companion" && input.workerId
      ? await selectedCompanion(input.workerId)
      : null;
  if (input.provider === "companion" && !companion) {
    throw new TakeError("Select a registered Companion from Fleet.", 409);
  }
  const status = companion?.status ?? videoStatus(settings);
  if (!status.ready) throw new TakeError(status.reason, 409);
  if (input.provider !== status.provider || input.model !== status.model) {
    throw new TakeError(
      "The video model changed. Refresh and approve the new provider.",
      409,
    );
  }
  if (
    input.castIds.length > status.castLimit ||
    new Set(input.castIds).size !== input.castIds.length
  ) {
    throw new TakeError(
      "The selected provider cannot use these cast references.",
    );
  }
  if (input.motionTakeId && status.provider !== "vivix_w1") {
    throw new TakeError("Only Vivix W1 supports a 3D motion reference.");
  }
  if (input.lora && !companion?.status.loras.includes(input.lora)) {
    throw new TakeError(
      "This adapter is unavailable on the selected Companion.",
      409,
    );
  }
  const durationSec = input.durationSec ?? shot.durationSec;
  if (!Number.isFinite(durationSec) || durationSec < 1 || durationSec > 30) {
    throw new TakeError("Choose a shot length from 1 to 30 seconds.");
  }

  const motion = input.motionTakeId
    ? await motionReference(project.id, shot, review, input.motionTakeId)
    : undefined;
  if (motion?.poster) {
    if (
      input.castIds.length !== shot.characterIds.length ||
      input.castIds.some((id, i) => id !== shot.characterIds[i]) ||
      durationSec !== shot.durationSec
    ) {
      throw new TakeError("The C++ guide requires the saved shot length and cast in portrait order. Reload this shot.", 409);
    }
  }
  const portraits = await castReferences(project.id, input.castIds);
  const useReferences = portraits.length > 0 || !!motion;
  const directorReferences = useReferences
    ? { portraitCount: portraits.length, motion: !!motion }
    : undefined;
  if (directorReferences) {
    // Check the final text including role bindings before creating any files.
    try {
      composeDirectorPrompt(input.prompt, directorReferences);
    } catch {
      throw new TakeError("Shorten the direction to leave room for the reference instructions.");
    }
  }
  if (status.provider === "vivix_w1") {
    const cfg = settings.vivix;
    if (!cfg) throw new TakeError("Configure Vivix W1 in MCP & Models.", 409);
    const conditioningMode = useReferences ? "multimodal_refs" : "first_frame";
    const estimate = estimateVivixShotCost({
      model: cfg.videoModel,
      resolution: cfg.resolution,
      durationSec,
      mode: conditioningMode,
      refImageCount: portraits.length + 1,
      refVideoSec: motion?.durationSec,
      heavyAction: isHeavyActionShot(input.prompt),
    });
    if (estimate.totalCredits > cfg.maxCreditsPerRun) {
      throw new TakeError(
        "This shot exceeds the configured Vivix credit cap.",
        409,
      );
    }
    // Never let one approval trigger a QA reroll or a different provider.
    settings = {
      ...settings,
      vivix: {
        ...cfg,
        conditioningMode,
        qaAutoRetry: false,
        fallbackToLocalLtx: false,
      },
    };
  }

  // For a native guide, use the paired clean JPEG directly. No viewport
  // capture, client-provided path, or scene export is needed.
  const bytes = input.frame
    ? Buffer.from(input.frame.slice(jpegPrefix.length), "base64")
    : motion?.poster ? await fs.readFile(motion.poster) : undefined;
  if (!bytes) throw new TakeError("Choose a camera frame for this take.");
  const videos = path.join(PROJECTS_ROOT, project.id, "videos");
  await fs.mkdir(videos, { recursive: true });
  if ((await fs.realpath(videos)) !== videos)
    throw new TakeError("Invalid project media directory.");
  const version = path.join(videos, randomUUID());
  await fs.mkdir(version);
  const frame = path.join(version, "camera.jpg");
  const output = path.join(version, "take.mp4");
  try {
    await saveFrame(bytes, frame);
  } catch (error) {
    await fs.rm(version, { recursive: true, force: true });
    throw error;
  }

  const prompt = input.prompt;
  if (companion) {
    try {
      await renderCompanion(companion, {
        aspect: project.aspectRatio,
        frame,
        output,
        durationSec,
        prompt,
        lora: input.lora,
      });
    } catch {
      throw new TakeError(
        "Companion did not return a valid video. Check the worker job in Fleet.",
        502,
      );
    }
  } else {
    await routeVideoGeneration(
      {
        prompt,
        outputAbsPath: output,
        durationSec,
        aspectRatio: project.aspectRatio,
        storyboardImageAbsPath: frame,
        cameraMove: input.cameraMove || shot.cameraMove,
        referenceImageAbsPaths: useReferences ? [...portraits, frame] : [],
        referenceVideoAbsPaths: motion ? [motion.file] : [],
        directorReferences,
      },
      settings,
    );
  }
  const media = await probeMedia(output);
  if (
    !media.hasVideo ||
    !Number.isFinite(media.durationSec) ||
    media.durationSec <= 0
  ) {
    throw new TakeError(
      "The provider returned an unusable video. Check the job before retrying.",
      502,
    );
  }
  return {
    video: toRelativeMediaPath(output),
    frame: toRelativeMediaPath(frame),
    durationSec: media.durationSec,
    provider: status.provider,
    model: status.model,
  };
}
