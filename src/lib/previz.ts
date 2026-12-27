import { z } from "zod";

export const shotEdit = z
  .object({
    id: z.string().min(1).max(128),
    framing: z.enum([
      "Wide",
      "Medium",
      "Close-Up",
      "Extreme Close-Up",
      "Over-the-Shoulder",
      "Tracking",
      "Aerial",
    ]),
    move: z.enum([
      "Static",
      "Push In",
      "Pull Out",
      "Crane",
      "Slow Pan",
      "Dolly Track",
      "Handheld",
    ]),
  })
  .strict();

export const direction = z
  .object({
    set: z.enum(["Forest", "City", "Hills"]),
    camera: z.enum([
      "Storyboard",
      "Static",
      "Push In",
      "Pull Out",
      "Crane",
      "Slow Pan",
      "Dolly Track",
    ]),
    grade: z.enum(["Natural", "Amber", "Noir", "Twilight"]),
    edits: z.array(shotEdit).max(2000).optional(),
    exposure: z.number().min(-0.3).max(0.3),
  })
  .strict();
export type Direction = z.infer<typeof direction>;
export const defaults: Direction = {
  set: "Hills",
  camera: "Storyboard",
  grade: "Natural",
  exposure: 0,
};

export type PreviewAsset = {
  episode: string;
  id: string;
  name: string;
  mediaPath: string;
  durationSec: number;
  type: "video";
};

export const handoff = z
  .object({ episode: z.string(), settings: direction })
  .strict();
export function matchesShots(settings: Direction, shots: { id: string }[]) {
  const ids = new Set(shots.map((s) => s.id));
  const edits = settings.edits || [];
  return (
    edits.every((s) => ids.has(s.id)) &&
    new Set(edits.map((s) => s.id)).size === edits.length
  );
}
