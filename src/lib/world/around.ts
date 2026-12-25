import type { Around, V3, World, WorldItem, WorldLight } from "./types";

/** One thing in the landscape around the set. */
export interface Spot {
  kind: "pine" | "leafy" | "house" | "tower" | "boulder";
  at: V3;
  size: V3;
  yaw: number;
  /** Picks one of the few shapes and colours of its kind. */
  look: number;
}

interface Plan {
  /** How far the landscape rises at the horizon, in metres. */
  hills: number;
  /** Share of the horizon that is open water. */
  sea: boolean;
  spots: Array<{ kind: Spot["kind"]; count: number; from: number; to: number }>;
  streets: "none" | "town" | "city";
}

export const AROUND_PLAN: Record<Around, Plan> = {
  none: { hills: 0, sea: false, spots: [], streets: "none" },
  fields: { hills: 14, sea: false, spots: [{ kind: "leafy", count: 90, from: 14, to: 210 }, { kind: "boulder", count: 40, from: 8, to: 80 }], streets: "none" },
  forest: { hills: 30, sea: false, spots: [{ kind: "pine", count: 420, from: 2, to: 150 }, { kind: "leafy", count: 110, from: 2, to: 90 }, { kind: "boulder", count: 60, from: 2, to: 50 }], streets: "none" },
  mountains: { hills: 130, sea: false, spots: [{ kind: "pine", count: 200, from: 18, to: 170 }, { kind: "boulder", count: 130, from: 4, to: 110 }], streets: "none" },
  town: { hills: 20, sea: false, spots: [{ kind: "leafy", count: 45, from: 6, to: 170 }], streets: "town" },
  city: { hills: 0, sea: false, spots: [{ kind: "leafy", count: 50, from: 6, to: 120 }], streets: "city" },
  sea: { hills: 40, sea: true, spots: [{ kind: "boulder", count: 120, from: 4, to: 90 }, { kind: "pine", count: 90, from: 48, to: 190 }], streets: "none" },
};

/** The same number for the same seed, so the landscape never changes between shots. */
function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BIG = new Set(["hills", "water", "figure"]);

/** Half the width and depth an item covers on the ground, however it is turned. */
function reach(item: WorldItem): [number, number] {
  const a = (item.yaw * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
  return [(item.size[0] * c + item.size[2] * s) / 2, (item.size[0] * s + item.size[2] * c) / 2];
}

/** Everything the landscape has to leave free: the set itself, where people go and where cameras go. */
function keepClear(world: World) {
  const boxes = world.items.filter((i) => i.kind !== "hills").map((i) => {
    const [w, d] = reach(i);
    return { x: i.at[0], z: i.at[2], w, d };
  });
  const points: Array<[number, number, number]> = [];
  for (const s of Object.values(world.shots)) {
    for (const m of Object.values(s.cast)) for (const p of [m.from, ...(m.via ?? []), m.to]) points.push([p[0], p[2], 1.4]);
    for (const k of s.camera.keys) {
      // From the camera to what it looks at, so nothing grows in between.
      const far = Math.hypot(k.target[0] - k.position[0], k.target[2] - k.position[2]);
      const steps = Math.min(30, Math.ceil(far / 1.5));
      for (let i = 0; i <= steps; i++) points.push([k.position[0] + ((k.target[0] - k.position[0]) * i) / Math.max(1, steps), k.position[2] + ((k.target[2] - k.position[2]) * i) / Math.max(1, steps), 1.6]);
    }
  }
  return (x: number, z: number, r: number) =>
    boxes.every((b) => Math.abs(x - b.x) > b.w + r || Math.abs(z - b.z) > b.d + r) && points.every(([px, pz, pr]) => Math.hypot(x - px, z - pz) > pr + r);
}

/** The middle and size of the set, leaving out hills and water that already reach to the horizon. */
export function setBounds(world: World): { x: number; z: number; r: number } {
  const items = world.items.filter((i) => !BIG.has(i.kind));
  if (items.length === 0) return { x: 0, z: 0, r: 5 };
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const i of items) {
    const [w, d] = reach(i);
    [x0, x1, z0, z1] = [Math.min(x0, i.at[0] - w), Math.max(x1, i.at[0] + w), Math.min(z0, i.at[2] - d), Math.max(z1, i.at[2] + d)];
  }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.min(60, Math.hypot(x1 - x0, z1 - z0) / 2) };
}

/** Is this place on the open water of a coast? The sea lies toward -Z, behind the ready-made shore. */
export const atSea = (around: Around, x: number, z: number) => AROUND_PLAN[around].sea && z < -9 + Math.sin(x * 0.05) * 3 + (Math.sin(x * 0.017 + 2) - 0.9) * 6;

/** How high the sun or moon stands, in degrees. */
export const SUN_HEIGHT: Record<WorldLight["mood"], number> = { day: 42, golden: 9, dusk: 5, night: 38, overcast: 48 };

/** The tallest anything may be at a place, so that a low sun still reaches the set, as on a location a crew would pick. */
export function sunLine(light: WorldLight, x: number, z: number): number {
  const height = SUN_HEIGHT[light.mood];
  if (height > 20) return Infinity;
  const off = Math.abs(((Math.atan2(x, z) * 180) / Math.PI - light.azimuth + 540) % 360 - 180);
  const open = Math.min(1, Math.max(0, (off - 24) / 70));
  return open >= 1 ? Infinity : (Math.hypot(x, z) * Math.tan((height * 0.6 * Math.PI) / 180)) / (1 - open);
}

/** Height of the far landscape above the ground, 0 near the set. */
export function landRise(around: Around, x: number, z: number, wave: (x: number, z: number) => number): number {
  const { hills } = AROUND_PLAN[around];
  const d = Math.hypot(x, z);
  const up = Math.min(1, Math.max(0, (d - 95) / 190));
  if (hills === 0 || up === 0) return 0;
  const coast = AROUND_PLAN[around].sea ? Math.min(1, Math.max(0, (z + 40) / 90)) : 1;
  return hills * up * up * (3 - 2 * up) * wave(x, z) * coast;
}

/** The trees, rocks and buildings around the set. Pure data, so the plan view, the checks and the renderer agree. */
export function landscape(world: World): Spot[] {
  const around = world.around ?? "none";
  const plan = AROUND_PLAN[around];
  const free = keepClear(world);
  const out: Spot[] = [];
  const middle = setBounds(world);
  if (plan.streets !== "none") {
    // Blocks of buildings along a grid of streets, all fronts to a street.
    const city = plan.streets === "city";
    const roll = dice(city ? 77 : 31);
    const [lot, street, rows] = city ? [22, 14, 5] : [11, 8, 7];
    const pitch = lot * 2 + street;
    for (let a = -rows; a <= rows; a++)
      for (let b = -rows * 2; b <= rows * 2; b++)
        for (const side of [-1, 1]) {
          const [r1, r2, r3, r4] = [roll(), roll(), roll(), roll()];
          const x = middle.x + a * pitch + side * (street / 2 + lot / 2);
          const z = middle.z + b * (lot + (city ? 3 : 0.4)) + (b % 5 === 0 ? 0.001 : 0);
          if (b % 5 === 0 || Math.hypot(x - middle.x, z - middle.z) > 190) continue;
          const w = lot * (city ? 0.86 + r1 * 0.12 : 0.92 + r1 * 0.07);
          const d = lot * (0.72 + r2 * 0.2);
          const h = city ? 14 + Math.pow(r3, 2.2) * 75 : 5 + r3 * 4.5;
          if (!free(x, z, lot / 2 + 0.5)) continue;
          // Size is width along the street, height, depth. The front looks to the street.
          out.push({ kind: city ? "tower" : "house", at: [x + side * (r4 - 0.5) * (city ? 1 : 1.4), 0, z], size: [w, h, d], yaw: side > 0 ? -90 : 90, look: Math.floor(r4 * 997) });
        }
  }
  for (const [n, group] of plan.spots.entries()) {
    const roll = dice(900 + n * 17);
    for (let i = 0; i < group.count; i++) {
      const [r1, r2, r3, r4, r5] = [roll(), roll(), roll(), roll(), roll()];
      const angle = r1 * Math.PI * 2;
      // More of them close by, where they are seen best.
      const d = middle.r * 0.55 + group.from + Math.pow(r2, 1.5) * (group.to - group.from);
      const x = middle.x + Math.sin(angle) * d;
      const z = middle.z + Math.cos(angle) * d;
      const size: V3 =
        group.kind === "pine" ? [3.4 + r3 * 2.2, 9 + r3 * 9, 3.4 + r3 * 2.2] : group.kind === "leafy" ? [5 + r3 * 4, 7 + r3 * 6, 5 + r3 * 4] : [0.5 + Math.pow(r3, 3) * 5, 0.35 + Math.pow(r3, 3) * 3.2, 0.5 + Math.pow(r4, 3) * 4];
      const room = group.kind === "boulder" ? size[0] / 2 : size[0] * 0.36;
      if (!free(x, z, room + 0.4) || atSea(around, x, z) || size[1] > sunLine(world.light, x, z)) continue;
      if (plan.streets !== "none" && out.some((o) => (o.kind === "house" || o.kind === "tower") && Math.abs(o.at[0] - x) < o.size[2] / 2 + room && Math.abs(o.at[2] - z) < o.size[0] / 2 + room)) continue;
      out.push({ kind: group.kind, at: [x, 0, z], size, yaw: r4 * 360, look: Math.floor(r5 * 997) });
    }
  }
  return out;
}

/** The parts of the landscape a camera can bump into or be blocked by, as items for the shot checks. */
export function obstacles(world: World): WorldItem[] {
  return landscape(world)
    .filter((s) => s.kind !== "boulder" || s.size[1] > 1)
    .map((s, i) => {
      const tree = s.kind === "pine" || s.kind === "leafy";
      return {
        id: `around-${i}`,
        kind: "box" as const,
        name: s.kind === "house" || s.kind === "tower" ? "a building" : tree ? "a tree" : "a rock",
        at: s.at,
        // A tree blocks with its trunk, not with the air under its crown.
        size: tree ? ([0.5, s.size[1] * 0.8, 0.5] as V3) : s.size,
        yaw: s.yaw,
        surface: "stone" as const,
        color: null,
      };
    });
}

const WORDS: Array<[Around, RegExp]> = [
  ["sea", /\bsea\b|ocean|shore|beach|coast|harbou?r|cliff/],
  ["city", /\bcity|skyscraper|downtown|metropolis|subway|taxi/],
  ["town", /\btown|village|market|street|alley|square/],
  ["mountains", /mountain|peak|gorge|valley|ravine|canyon|dragon|fortress|castle/],
  ["forest", /forest|woods?\b|trees|jungle/],
];
export const guessAround = (text: string): Around => WORDS.find(([, re]) => re.test(text.toLowerCase()))?.[0] ?? "fields";
