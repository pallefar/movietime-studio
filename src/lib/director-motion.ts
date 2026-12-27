import { z } from "zod";
import type { DirectorShot, Take } from "./director";
import type { Shot } from "./types";

const uuid = z.string().uuid();
type Source = Pick<Shot, "id" | "projectId" | "shotNumber" | "videoPath" | "storyboardImagePath" | "durationSec">;
type Review = DirectorShot["review"];

// Shared by the picker and the server. A filename or a C++ label alone does
// not establish ownership. Both source and review must point to this take.
export function motionGuide(source: Source, review: Review, take: Take) {
  if (
    !take.video || take.shotId !== source.id || !uuid.safeParse(take.id).success ||
    !Number.isFinite(take.duration) || take.duration <= 0
  ) return;
  const root = `projects/${source.projectId}/exports/director/`;
  if (take.blend) {
    const folder = root + take.id;
    if (take.video === folder + "/preview.mp4" && take.blend === folder + "/scene.blend") {
      return { kind: "blender" as const, video: take.video, take };
    }
    return;
  }
  if (
    review?.takeId !== take.id ||
    !Number.isSafeInteger(source.shotNumber) || source.shotNumber < 1 ||
    !take.video.startsWith(root) || take.duration !== source.durationSec
  ) return;
  // A native sequence has a UUID directory shared by all numbered pairs.
  // Never infer a motion source from the narrated master or a finish export.
  const batch = take.video.slice(root.length).split("/", 1)[0];
  if (!uuid.safeParse(batch).success) return;
  const stem = root + batch + "/" + String(source.shotNumber).padStart(2, "0");
  const video = stem + ".mp4";
  const poster = stem + ".jpg";
  if (
    take.video !== video || source.videoPath !== video || take.poster !== poster ||
    review.still !== poster || source.storyboardImagePath !== poster
  ) return;
  return { kind: "cpp" as const, video, poster, take };
}
