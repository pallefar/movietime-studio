/** What the 3D Characters page offers, with Tripo's list prices in dollars of 2 January 2027. */
export const QUALITY = {
  standard: { label: "Standard", model: "v3.1-20260211", text: 0.2, picture: 0.3 },
  best: { label: "Best", model: "v3.5-20261108", text: 0.4, picture: 0.4 },
} as const;
export type Quality = keyof typeof QUALITY;
export const RIG_PRICE = 0.25;
export const MOVE_PRICE = 0.1;

const BIPED = ["idle", "walk", "run", "turn", "jump", "climb", "dive", "slash", "shoot", "hurt", "fall"];
const OTHER: Record<string, string> = {
  quadruped: "quadruped:walk",
  hexapod: "hexapod:walk",
  octopod: "octopod:walk",
  serpentine: "serpentine:march",
  aquatic: "aquatic:march",
};

/** The ready-made movements that fit a kind of skeleton. */
export const movesFor = (rigType: string): string[] => (rigType === "biped" ? BIPED : OTHER[rigType] ? [OTHER[rigType]] : []);
export const moveName = (id: string) => {
  const word = id.split(":").at(-1)!;
  return word[0].toUpperCase() + word.slice(1);
};
export const dollars = (n: number) => `$${n.toFixed(2)}`;

export interface Character3d {
  id: string;
  name: string;
  from: "picture" | "text";
  prompt: string;
  /** Media paths, relative to the data folder. */
  picture: string | null;
  quality: Quality;
  status: "working" | "ready" | "failed";
  step: string | null;
  error: string | null;
  /** The Tripo task being waited for. Kept on disk, because it is already paid for when the studio restarts. */
  job: { kind: "model" | "check" | "rig" | "move"; task: string; move?: string } | null;
  modelTask: string | null;
  model: string | null;
  /** Tripo's free check: can it get a skeleton, and which kind. Null when it was not checked. */
  check: { ok: boolean; type: string } | null;
  rigTask: string | null;
  rigged: string | null;
  moves: Array<{ id: string; file: string }>;
  clips: Array<{ name: string; file: string }>;
  /** Dollars Tripo reported for this character. */
  spent: number;
  createdAt: string;
}
