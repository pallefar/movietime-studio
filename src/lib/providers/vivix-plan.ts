// Shared by the review panel, cost estimator and provider. No network or file access.
import type { MotionControlConfig } from "../types";
import type { VideoGenRequest } from "./types";

/**
 * Splits any shot duration into minimal seamless Vivix W1.2 segments (each 5..15s integer).
 * Per Vivix W1.2 technical report & field best practices:
 *   - Standard narrative/establishing/character shots: 10-15s beats (2.7x fewer cuts!)
 *   - Heavy combat / dense crowd / complex physical-contact shots: cap to 6-8s focused
 *     single-action beats so motion stays crisp and physically coherent.
 */
export function planVivixSegments(
  totalSec: number,
  opts: { heavyAction?: boolean } = {}
): number[] {
  const maxSeg = opts.heavyAction ? 8 : 15;
  const clamped = Math.max(5, Math.ceil(totalSec));
  if (clamped <= maxSeg) return [clamped];
  const count = Math.ceil(clamped / maxSeg);
  const base = Math.floor(clamped / count);
  const rem = clamped - base * count;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(Math.max(5, Math.min(maxSeg, base + (i < rem ? 1 : 0))));
  }
  return out;
}

export function isHeavyActionShot(prompt: string, motionControl?: MotionControlConfig): boolean {
  if ((motionControl?.motionIntensity ?? 0) >= 8) return true;
  if (motionControl?.subjectAction === "Sword / Combat Choreography") return true;
  return /\b(battle|clash|swordfight|charging army|siege|dragon attack|balrog|storm of arrows|duel|horde|armies collide)\b/i.test(
    prompt || ""
  );
}

/** Preserve the reviewed direction verbatim. Layout is never a cast member. */
export function composeDirectorPrompt(
  prompt: string,
  refs: NonNullable<VideoGenRequest["directorReferences"]>
): string {
  if (
    !refs || !Number.isInteger(refs.portraitCount) ||
    refs.portraitCount < 0 || refs.portraitCount > 4 || typeof refs.motion !== "boolean"
  ) {
    throw new Error("Choose up to four ordered portraits and one optional motion guide.");
  }
  const text = prompt.trim();
  if (!text) throw new Error("Enter a shot direction before generating.");
  const bindings = Array.from({ length: refs.portraitCount }, (_, i) =>
    `Image ${i + 1} is portrait ${i + 1} for character identity.`
  );
  bindings.push(`Image ${refs.portraitCount + 1} sets the scene layout, framing and lighting.`);
  if (refs.motion) bindings.push("Video 1 guides camera movement, blocking and timing.");
  const composed = bindings.join(" ") + "\n\n" + text;
  if (composed.length > 2000) {
    throw new Error("Shorten the shot direction so the prompt and reference bindings fit in 2,000 characters.");
  }
  return composed;
}
