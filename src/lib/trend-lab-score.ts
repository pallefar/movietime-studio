import type { EngineId } from "./trend-lab";

/** What a score is made of. The weights say how much each part counts, and add up to 100. */
export const SCORE_PARTS = [
  { id: "hook", label: "Hook", weight: 25, ask: "Do the first two seconds give a reason to stay? 2: a logo, a slow start or nothing happening. 5: clear but ordinary. 8: a striking picture or an open question at once." },
  { id: "pacing", label: "Pacing", weight: 15, ask: "Does every shot bring something new, for as long as it is interesting? 2: drags or is a blur. 5: even, with some dead moments. 8: no moment to leave." },
  { id: "story", label: "Story and payoff", weight: 20, ask: "Is there one clear idea that builds to a payoff? 2: unconnected pictures. 5: clear, but the end is weak. 8: the payoff answers the hook." },
  { id: "picture", label: "Picture", weight: 15, ask: "Light, framing and consistency, and visible AI mistakes such as changing faces, hands or objects. 2: mistakes distract. 5: some can be seen. 8: none stand out." },
  { id: "sound", label: "Sound and voice", weight: 10, ask: "Is speech clear, and do music and effects support the picture? 2: unpleasant or unclear. 5: does its job. 8: adds to the effect." },
  { id: "captions", label: "Captions", weight: 10, ask: "Can it be followed without sound, and is the text large, short and clear of the app's buttons? 2: lost without sound. 5: readable with flaws. 8: easy at a glance." },
  { id: "ending", label: "Ending", weight: 5, ask: "Does it end on purpose: a loop, a question or a clear next step? 2: just stops. 5: ends neatly. 8: makes you replay or act." },
] as const;
export type ScorePart = (typeof SCORE_PARTS)[number]["id"];

export type Purpose = "views" | "ad";

export interface Improvement {
  part: ScorePart | null;
  /** Moment in the video, in seconds. Null when it is about the whole video. */
  at: number | null;
  problem: string;
  fix: string;
  effort: "small" | "medium" | "large" | null;
}

export interface Review {
  engine: EngineId;
  purpose: Purpose;
  parts: Array<{ id: ScorePart; score: number | null; reason: string | null }>;
  strengths: string[];
  improvements: Improvement[];
}

/** Weighted average of the parts that could be judged, out of 100. Null when less than half could be. */
export function totalScore(parts: Review["parts"]): number | null {
  let weight = 0;
  let sum = 0;
  for (const { id, weight: w } of SCORE_PARTS) {
    const score = parts.find((p) => p.id === id)?.score;
    if (score == null) continue;
    weight += w;
    sum += w * score;
  }
  return weight >= 50 ? Math.round((sum / weight) * 10) : null;
}
