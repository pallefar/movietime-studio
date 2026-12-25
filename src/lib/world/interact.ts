import { markOf, placeAt, routeOf } from "./camera";
import type { Mark, ShotStaging, V3, World, WorldItem } from "./types";

/** Ready-made ways for people to deal with each other and with things. Each writes ordinary marks, so everything stays adjustable. */
export const INTERACTIONS = {
  approach: { label: "Walks up to", with: "any" },
  meet: { label: "Meets halfway", with: "figure" },
  talk: { label: "Talks with", with: "figure" },
  follow: { label: "Follows", with: "figure" },
  circle: { label: "Circles around", with: "any" },
  leave: { label: "Walks away from", with: "any" },
  look: { label: "Looks at", with: "any" },
  sit: { label: "Sits down on", with: "thing" },
  carry: { label: "Carries", with: "thing" },
  give: { label: "Hands over to", with: "figure" },
} as const;
export type InteractionId = keyof typeof INTERACTIONS;

const flat = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const facing = (a: V3, b: V3) => (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI;
/** A place "gap" metres from b, on the side of a. */
const beside = (a: V3, b: V3, gap: number): V3 => {
  const d = Math.max(0.01, flat(a, b));
  return [b[0] + ((a[0] - b[0]) * gap) / d, a[1], b[2] + ((a[2] - b[2]) * gap) / d];
};
/** Walking covers about 1.4 m a second. Longer ways are run. */
const pace = (way: number, seconds: number) => (way / Math.max(0.5, seconds) > 2.1 ? "run" : "walk") as "run" | "walk";
const room = (item: WorldItem) => (item.kind === "figure" ? 1 : Math.max(item.size[0], item.size[2]) / 2 + 0.5);

/** Small things can be carried and handed over. */
export const canCarry = (item: WorldItem) => ["box", "rock", "model"].includes(item.kind) && Math.max(...item.size) <= 1.4;

export function interact(world: World, staging: ShotStaging, whoId: string, otherId: string, kind: InteractionId, seconds: number): ShotStaging {
  const who = world.items.find((i) => i.id === whoId);
  const other = world.items.find((i) => i.id === otherId);
  if (!who || !other || who === other) return staging;
  const [a, b] = [markOf(who, staging), markOf(other, staging)];
  const base: Mark = { from: a.from, to: a.from, yaw: a.yaw, action: "stand", carry: a.carry ?? null };
  const cast: Record<string, Mark> = { ...staging.cast };
  const moving = other.kind === "figure" && flat(b.from, b.to) > 0.05;
  const goal = moving ? placeAt(b, 1).at : b.from;
  switch (kind) {
    case "approach": {
      const to = beside(a.from, goal, room(other));
      const way = flat(a.from, to);
      const need = Math.min(0.85, Math.max(0.2, way / 1.4 / seconds));
      cast[whoId] = { ...base, to, yaw: facing(a.from, goal), action: pace(way, need * seconds), end: need, then: "stand", look: otherId };
      break;
    }
    case "meet": {
      const middle: V3 = [(a.from[0] + b.from[0]) / 2, a.from[1], (a.from[2] + b.from[2]) / 2];
      const way = Math.max(0, flat(a.from, b.from) / 2 - 0.5);
      const need = Math.min(0.85, Math.max(0.2, way / 1.4 / seconds));
      const go = (from: V3, id: string): Mark => ({ from, to: way > 0.05 ? beside(from, middle, 0.5) : from, yaw: facing(from, middle), action: pace(way, need * seconds), end: need, then: "stand", look: id });
      cast[whoId] = { ...go(a.from, otherId), carry: a.carry ?? null };
      cast[otherId] = { ...go(b.from, whoId), carry: b.carry ?? null };
      break;
    }
    case "talk": {
      // Close enough to talk. The other one stays and listens.
      const from = flat(a.from, b.from) > 1.8 ? beside(a.from, b.from, 1.2) : a.from;
      cast[whoId] = { ...base, from, to: from, yaw: facing(from, b.from), action: "talk", look: otherId };
      cast[otherId] = { ...b, from: b.from, to: b.from, via: [], yaw: facing(b.from, from), action: b.action === "sit" ? "sit" : "stand", look: whoId };
      break;
    }
    case "follow": {
      const path = routeOf(b);
      const back = beside(moving ? ([2 * b.from[0] - path[1][0], b.from[1], 2 * b.from[2] - path[1][2]] as V3) : a.from, b.from, 1.7);
      const to = moving ? beside(path[path.length - 2], b.to, 1.7) : back;
      cast[whoId] = { ...base, from: back, to, via: [...(moving ? [b.from] : []), ...(b.via ?? [])].slice(0, 8), yaw: facing(back, b.from), action: moving ? (b.action === "run" ? "run" : "walk") : "stand", start: b.start, end: b.end, look: otherId };
      break;
    }
    case "circle": {
      const r = Math.max(room(other) + 0.6, Math.min(4, flat(a.from, goal)));
      const from0 = (facing(goal, a.from) * Math.PI) / 180;
      // As much of the circle as fits the time at a walk.
      const turn = Math.min(Math.PI * 1.9, (seconds * 1.35) / r);
      const at = (k: number): V3 => [goal[0] + Math.sin(from0 + turn * k) * r, a.from[1], goal[2] + Math.cos(from0 + turn * k) * r];
      cast[whoId] = { ...base, from: at(0), via: [at(1 / 6), at(2 / 6), at(3 / 6), at(4 / 6), at(5 / 6)], to: at(1), action: "walk", look: otherId };
      break;
    }
    case "leave": {
      const d = Math.max(0.01, flat(goal, a.from));
      const far = seconds * 1.35;
      const to: V3 = [a.from[0] + ((a.from[0] - goal[0]) / d) * far, a.from[1], a.from[2] + ((a.from[2] - goal[2]) / d) * far];
      cast[whoId] = { ...base, to, yaw: facing(a.from, to), action: "walk" };
      break;
    }
    case "look":
      cast[whoId] = { ...a, look: otherId, ...(flat(a.from, a.to) < 0.05 ? { yaw: facing(a.from, goal) } : {}) };
      break;
    case "sit": {
      const edge = beside(a.from, goal, Math.min(other.size[0], other.size[2]) / 2 + 0.05);
      const away = facing(goal, a.from);
      cast[whoId] = { ...base, from: [edge[0], a.from[1], edge[2]], to: [edge[0], a.from[1], edge[2]], yaw: away, action: "sit" };
      break;
    }
    case "carry":
      cast[whoId] = { ...a, carry: otherId, giveTo: null };
      break;
    case "give": {
      const from = beside(a.from, b.from, 0.95);
      cast[whoId] = { ...base, from, to: from, yaw: facing(from, b.from), action: "reach", look: otherId, giveTo: otherId };
      cast[otherId] = { ...b, from: b.from, to: b.from, via: [], yaw: facing(b.from, from), action: "reach", look: whoId, carry: null };
      break;
    }
  }
  return { ...staging, cast };
}
