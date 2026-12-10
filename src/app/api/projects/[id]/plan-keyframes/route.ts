import path from "node:path";
import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import {
  getProject,
  getProjectBundle,
  listCharacters,
  listLocations,
  listShots,
  upsertShot,
} from "@/lib/db";
import { getProjectSubdir, resolveMediaPath, toRelativeMediaPath } from "@/lib/paths";
import { routeImageGeneration } from "@/lib/providers/router";
import type { Shot, ShotKeyframe } from "@/lib/types";

function buildKeyframesForShot(
  shot: Shot,
  charNames: string[],
  locName: string,
  segmentSec = 8
): ShotKeyframe[] {
  const isTitle =
    shot.actionPrompt.includes("[THEME INTRO]") ||
    shot.actionPrompt.includes("[CHAPTER CUT-OVER]") ||
    shot.actionPrompt.includes("[THEME OUTRO]");

  const count = isTitle
    ? 1
    : shot.durationSec <= 10
    ? 1
    : Math.max(2, Math.min(8, Math.ceil(shot.durationSec / segmentSec)));

  const prose =
    shot.dialogue.map((d) => d.text).join(" ").trim() ||
    shot.actionPrompt.replace(/\[[^\]]+\]/g, "").trim();
  const sentences = prose
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const castTag = charNames.length > 0 ? `Cast: ${charNames.join(", ")}. ` : "";
  const locTag = locName ? `Setting: ${locName}. ` : "";

  const kfs: ShotKeyframe[] = [];
  for (let i = 0; i < count; i++) {
    const role: ShotKeyframe["role"] =
      i === 0 ? "start" : i === count - 1 ? "end" : "mid";
    const timeSec = Math.min(
      Math.max(0, Math.round(shot.durationSec - 1)),
      i * segmentSec
    );

    // Slice prose sentences evenly across keyframes so each 8s beat has its own visual framing
    const sStart = Math.floor((i * sentences.length) / count);
    const sEnd = Math.max(
      sStart + 1,
      Math.floor(((i + 1) * sentences.length) / count)
    );
    const beatSnippet =
      sentences.slice(sStart, sEnd).join(" ").slice(0, 180) ||
      prose.slice(0, 180);

    const framingHint =
      role === "start"
        ? `Opening ${shot.shotType} establishing frame`
        : role === "end"
        ? `Closing resolution frame (${shot.cameraMove} complete)`
        : `Mid-scene progression frame #${i + 1} (${shot.cameraMove})`;

    kfs.push({
      id: uuidv4(),
      index: i + 1,
      timeSec,
      role,
      prompt: `${framingHint}. ${locTag}${castTag}Beat: ${beatSnippet}`,
      imagePath: shot.keyframes?.[i]?.imagePath,
    });
  }
  return kfs;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      episodeId?: string;
      shotId?: string;
      segmentSec?: number;
      generateImages?: boolean;
      limit?: number;
    };

    const segmentSec = Math.max(4, Math.min(12, Number(body.segmentSec) || 8));
    const [allShots, characters, locations] = await Promise.all([
      listShots(id, body.episodeId),
      listCharacters(id),
      listLocations(id),
    ]);

    const charMap = new Map(characters.map((c) => [c.id, c]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const targetShots = body.shotId
      ? allShots.filter((s) => s.id === body.shotId)
      : allShots;

    let totalKeyframes = 0;
    let imagesGenerated = 0;
    const maxImages = Math.max(1, Math.min(20, Number(body.limit) || 6));
    const sbDir = getProjectSubdir(id, "storyboards");

    for (const shot of targetShots) {
      const charNames = shot.characterIds
        .map((cid) => charMap.get(cid)?.name)
        .filter((n): n is string => Boolean(n));
      const loc = shot.locationId ? locMap.get(shot.locationId) : undefined;

      const keyframes =
        shot.keyframes && shot.keyframes.length > 0 && body.generateImages
          ? [...shot.keyframes]
          : buildKeyframesForShot(shot, charNames, loc?.name || "", segmentSec);

      if (body.generateImages && imagesGenerated < maxImages) {
        const refPaths: string[] = [];
        for (const cid of shot.characterIds) {
          const ch = charMap.get(cid);
          if (ch?.referenceImages?.front) {
            refPaths.push(resolveMediaPath(ch.referenceImages.front));
          }
        }
        if (loc?.referenceImage) {
          refPaths.push(resolveMediaPath(loc.referenceImage));
        }

        for (let i = 0; i < keyframes.length && imagesGenerated < maxImages; i++) {
          const kf = keyframes[i];
          if (kf.imagePath && /\.(jpe?g|png|webp)$/i.test(kf.imagePath)) {
            continue;
          }
          const outPath = path.join(sbDir, `kf_${shot.id}_${kf.index}.png`);
          const res = await routeImageGeneration({
            prompt: `${project.visualStyleGuide.cinematography}. ${kf.prompt}`,
            outputAbsPath: outPath,
            aspectRatio: project.aspectRatio,
            referenceImageAbsPaths: refPaths,
            label: `SHOT ${shot.shotNumber} · KF ${kf.index}/${keyframes.length} (${kf.role.toUpperCase()} @ ${kf.timeSec}s)`,
            subtitle: kf.prompt,
          });
          kf.imagePath = toRelativeMediaPath(res.absPath);
          imagesGenerated++;
        }
      }

      totalKeyframes += keyframes.length;
      await upsertShot({
        ...shot,
        keyframes,
      });
    }

    return NextResponse.json({
      ok: true,
      shotsUpdated: targetShots.length,
      totalKeyframes,
      imagesGenerated,
      bundle: await getProjectBundle(id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Keyframe planning failed" },
      { status: 500 }
    );
  }
}
