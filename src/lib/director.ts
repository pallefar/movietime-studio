import { z } from "zod";
import type { Shot } from "./types";

export const sets = [
  "forge",
  "workshop",
  "hall",
  "forest",
  "city",
  "coast",
  "mountains",
  "interior",
  "observatory",
  "grove",
  "citadel",
  "voyage",
] as const;
export const props = [
  "crucible",
  "ring",
  "anvil",
  "table",
  "sword",
  "crystal",
  "jewels",
  "none",
] as const;
export const actions = [
  "idle",
  "reach",
  "talk",
  "turn",
  "strike",
  "walk",
] as const;
export const lights = ["ember", "daylight", "moonlight", "sunset"] as const;
export const sky = {
  ember: "#37202a",
  daylight: "#b5dafa",
  moonlight: "#14213c",
  sunset: "#ffb47c",
};
export const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
function triple(min: number, max: number) {
  const n = z.number().finite().min(min).max(max);
  return z.tuple([n, n, n]);
}
const vector = triple(-500, 500);
const camera = z
  .object({ position: vector, target: vector, fov: z.number().min(12).max(95) })
  .strict()
  .refine(
    (c) => Math.hypot(...c.position.map((n, i) => n - c.target[i])) > 0.01,
    "Camera needs a distinct target",
  );
const adjustment = z
  .object({
    id: identifier,
    position: vector.optional(),
    rotation: vector.optional(),
    scale: triple(0.0001, 500).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
  })
  .strict();
const shape = z
  .object({
    adult: z.boolean().optional(),
    set: z.enum(sets),
    prop: z.enum(props),
    actors: z.number().int().min(0).max(6),
    action: z.enum(actions),
    lighting: z.enum(lights),
    camera,
    endCamera: camera,
    prompt: z.string().max(8000),
    duration: z
      .number()
      .min(1 / 12)
      .max(7200),
    adjustments: z.array(adjustment).max(1000),
  })
  .strict();
export const shotPatch = shape.partial().strict();
// This data belongs to the project. Chat patches cannot grant prompt approval.
const reviewImage = z.string().max(512).regex(
  /^projects\/[A-Za-z0-9_-]+\/(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i,
);
const review = z.object({
  takeId: z.string().uuid(),
  still: reviewImage,
  image: reviewImage.optional(),
  imageLabel: z.string().max(160).optional(),
  note: z.string().max(600),
  approvedPrompt: z.string().trim().min(1).max(2000).optional(),
}).strict();
export const directorShot = shape.extend({
  review: review.optional(),
  id: identifier,
  seed: z.number().int().min(0).max(2147483647),
});
export type DirectorShot = z.infer<typeof directorShot>;
export type Adjustment = z.infer<typeof adjustment>;
export type Vec3 = z.infer<typeof vector>;
export type Camera = z.infer<typeof camera>;
export type SceneNode = {
  id: string;
  parent?: string;
  name: string;
  shape: "group" | "box" | "sphere" | "cylinder" | "cone" | "torus" | "rock";
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  metal?: number;
  rough?: number;
  emission?: number;
};
export type Revision = { revision: number; shot: DirectorShot };
export type Take = {
  id: string;
  shotId: string;
  label: string;
  video?: string;
  poster?: string;
  blend?: string;
  duration: number;
  created: string;
};
export type Job = {
  id: string;
  state: "Building" | "Ready" | "Failed";
  error?: string;
  take?: Take;
};
export function worldKey(s: DirectorShot) {
  return [s.set, s.actors, s.prop, s.seed].join(":");
}
export function applyEdits(nodes: SceneNode[], edits: Adjustment[]) {
  const changes = new Map(edits.map((e) => [e.id, e]));
  const inherited = new Map<string, string>();
  return nodes.map((n) => {
    const edit = changes.get(n.id);
    const color = edit?.color || (n.parent && inherited.get(n.parent));
    if (color) inherited.set(n.id, color);
    return { ...n, ...edit, color: color || n.color };
  });
}
export function editShot(s: DirectorShot, raw: unknown): DirectorShot {
  const patch = shotPatch.parse(raw);
  const edits = new Map(
    (patch.set && patch.set !== s.set ? [] : s.adjustments).map((e) => [
      e.id,
      e,
    ]),
  );
  for (const change of patch.adjustments || [])
    edits.set(change.id, { ...edits.get(change.id), ...change });
  const next = directorShot.parse({
    ...s,
    ...patch,
    adjustments: Array.from(edits.values()),
  });
  if (next.review && next.prompt !== s.prompt) delete next.review.approvedPrompt;
  return next;
}

export function promptReady(shot: DirectorShot, text: string) {
  if (!shot.review) return true;
  return !!text.trim() && text.trim() === shot.prompt.trim()
    && shot.review.approvedPrompt === text.trim();
}
export function initialShot(s: Shot, location: string): DirectorShot {
  const text = (s.actionPrompt + " " + location).toLowerCase();
  const stages: [RegExp, DirectorShot["set"]][] = [
    [/recoil/, "hall"],
    [/crucible|cavern|forge|lava|volcano|hammer|engraving/, "forge"],
    [/artisan|workshop|smith|laboratory/, "workshop"],
    [/observatory|orrery|planet|starfield/, "observatory"],
    [/\b(ships?|fleet|sailboats?|voyage|sails?)\b/, "voyage"],
    [/citadel|fortress|white towers/, "citadel"],
    [/grove|two trees|luminous trees/, "grove"],
    [/forest|tree|wood/, "forest"],
    [/port\b|harbor|ocean|shore|beach|coast|sea\b/, "coast"],
    [/tower|street|city|town|market/, "city"],
    [/hill|summit|mountain|peak|valley/, "mountains"],
    [/room|home|house|cabin|tavern|desk/, "interior"],
  ];
  const set = /artisan|workshop/.test(s.actionPrompt.toLowerCase()) && !/recoil/.test(text)
    ? "workshop"
    : stages.find(([regex]) => regex.test(text))?.[1] ?? "hall";
  const objects: [RegExp, DirectorShot["prop"]][] = [
    [/crucible|pour molten/, "crucible"],
    [/\bring\b|band geometry/, "ring"],
    [/hammer|anvil/, "anvil"],
    [/blade|sword/, "sword"],
    [/jewels|three (gems|crystals)/, "jewels"],
    [/gem|crystal|jewel/, "crystal"],
  ];
  const prop = objects.find(([regex]) => regex.test(text))?.[1] ??
    (/workshop|interior/.test(set) ? "table" : "none");
  // Frame the new landscapes around their subjects, clear of the moving models.
  const establishing: Partial<Record<DirectorShot["set"], [Vec3, Vec3]>> = {
    observatory: [[2.4, 2.4, 6.45], [0, 1.5, 0]],
    voyage: [[7, 5, 15], [0, 2.4, -1]],
    grove: [[1.35, 1.55, 10.5], [0, 3, -2]],
    citadel: [[-5.4, 4.85, 13], [0, 3.8, -6]],
  };
  const actors = Math.min(
    6,
    s.characterIds.length ||
      (prop === "jewels" || /band geometry|crucible|empty |landscape|no people/.test(text)
        ? 0
        : /two (?!trees|ships)|pair |couple|both |duel/.test(text)
          ? 2
          : establishing[set] ? 0 : 1),
  );
  const action: DirectorShot["action"] = /hammer|strike/.test(text)
    ? "strike"
    : /recoil|turns? |looks? back/.test(text)
      ? "turn"
      : /reach|hands|offer/.test(text)
        ? "reach"
        : /walk|run|advance/.test(text)
          ? "walk"
          : /speaks?|talk|says?/.test(text)
            ? "talk"
            : "idle";
  const close = s.shotType.includes("Close-Up"),
    detail = !actors && prop !== "none";
  const wide = !actors && !detail ? establishing[set] : undefined;
  const distance = wide ? wide[0][2] : detail
    ? prop === "ring"
      ? 0.94
      : 1.55
    : close
      ? 2
      : s.shotType === "Wide"
        ? 7
        : Math.max(4, actors * 1.78);
  const x = close && actors > 1 ? -0.875 * (actors - 1) : 0;
  const target: Vec3 = wide?.[1] ?? [
    x,
    detail ? (prop === "crucible" ? 1.28 : 1.16) : close ? 1.54 : 1.04,
    detail ? 0.85 : 0.22,
  ];
  const position: Vec3 = wide?.[0] ?? [
    x + distance * 0.21,
    s.shotType === "Aerial" ? 7 : detail ? 1.62 : close ? 1.66 : 2.03,
    target[2] + distance,
  ];
  if (prop === "ring" && detail) {
    position[0] = -0.36;
    position[1] = 1.34;
  }
  if (prop === "jewels" && detail) {
    position[2] = 2.8;
    target[1] = 1.35;
  }
  if (prop === "crucible" && detail) {
    position[1] = 1.93;
  }
  const end: Vec3 = [...position];
  switch (s.cameraMove) {
    case "Push In":
      end[2] -= distance * 0.24;
      break;
    case "Pull Out":
      end[2] += distance * 0.35;
      break;
    case "Slow Pan":
    case "Dolly Track":
      end[0] -= distance * 0.55;
      break;
    case "Crane":
      end[1] += distance * 0.45;
      break;
    case "Handheld":
      end[0] -= 0.2;
      break;
  }
  let seed = 7;
  for (const c of s.locationId || s.sceneId)
    seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  return {
    id: s.id,
    seed,
    set,
    prop,
    action,
    actors,
    lighting: /night|moon|dark|recoil/.test(text)
      ? "moonlight"
      : set === "forge"
        ? "ember"
        : /sunset|dusk/.test(text)
          ? "sunset"
          : "daylight",
    duration: Math.min(7200, Math.max(1 / 12, s.durationSec || 4)),
    prompt: s.actionPrompt.slice(0, 8000),
    camera: { position, target, fov: 36 },
    endCamera: { position: end, target, fov: 36 },
    adjustments: [],
  };
}
