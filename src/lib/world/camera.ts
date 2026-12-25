import { obstacles } from "./around";
import { MOVES, type Action, type CameraKey, type Mark, type MoveId, type ShotCamera, type ShotStaging, type V3, type World, type WorldItem } from "./types";

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const mix = (a: V3, b: V3, k: number): V3 => add(a, scale(sub(b, a), k));
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: V3) => Math.sqrt(dot(a, a));
export const unit = (a: V3): V3 => scale(a, 1 / Math.max(length(a), 1e-6));
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
/** Turns a vector around the vertical axis. */
export const turn = (v: V3, degrees: number): V3 => {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
};

/** Vertical angle of view in degrees. A tall film turns the full-frame camera on its side. */
export function verticalFov(lens: number, aspect: number): number {
  const height = aspect < 1 ? 36 : 36 / aspect;
  return deg(2 * Math.atan(height / 2 / lens));
}

export function markOf(item: WorldItem, staging?: ShotStaging): Mark {
  return staging?.cast[item.id] ?? { from: item.at, to: item.at, yaw: item.yaw, action: "stand" };
}

/** The points a person passes, first and last included. */
export const routeOf = (mark: Mark): V3[] => [mark.from, ...(mark.via ?? []), mark.to];

interface Route {
  points: V3[];
  /** Metres walked at each point. */
  far: number[];
}
const routes = new WeakMap<Mark, Route>();

function routeLine(mark: Mark): Route {
  const saved = routes.get(mark);
  if (saved) return saved;
  const stops = routeOf(mark);
  const points: V3[] = [];
  if (stops.length === 2) points.push(...stops);
  else
    for (let i = 0; i < stops.length - 1; i++) {
      const [p0, p1, p2, p3] = [stops[Math.max(0, i - 1)], stops[i], stops[i + 1], stops[Math.min(stops.length - 1, i + 2)]];
      for (let k = i === 0 ? 0 : 1; k <= 16; k++) {
        const u = k / 16;
        points.push([0, 1, 2].map((a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * u + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * u * u + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * u * u * u)) as V3);
      }
    }
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  const made = { points, far };
  routes.set(mark, made);
  return made;
}

export const routeLength = (mark: Mark) => routeLine(mark).far.at(-1)!;

function along(route: Route, metres: number): V3 {
  const { points, far } = route;
  const i = far.findIndex((f, j) => j > 0 && metres <= f);
  if (i < 0) return points[points.length - 1];
  return mix(points[i - 1], points[i], (metres - far[i - 1]) / Math.max(1e-6, far[i] - far[i - 1]));
}

export function placeAt(mark: Mark, t: number): { at: V3; yaw: number; walked: number } {
  const route = routeLine(mark);
  const flat = route.far[route.far.length - 1];
  const [start, end] = [mark.start ?? 0, mark.end ?? 1];
  const k = clamp((clamp(t, 0, 1) - start) / Math.max(0.01, end - start), 0, 1);
  const walked = flat * k;
  let yaw = mark.yaw;
  if (flat > 0.05 && (mark.action === "walk" || mark.action === "run")) {
    // Someone who walks faces the way they go.
    const near = Math.min(0.3, flat / 4);
    const [a, b] = [along(route, Math.max(0, walked - near)), along(route, Math.min(flat, walked + near))];
    yaw = deg(Math.atan2(b[0] - a[0], b[2] - a[2]));
  }
  return { at: flat > 0 ? along(route, walked) : mix(mark.from, mark.to, k), yaw, walked };
}

export interface Act {
  at: V3;
  yaw: number;
  walked: number;
  action: Action;
  /** What they do while they don't move, and how much of "action" shows, 0 to 1. */
  rest: Action;
  blend: number;
  /** Turn of the head against the body, in degrees: to the side and up. */
  head: [number, number];
}

const gentle = (x: number) => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Everything about a person at one moment: place, walk, what they look at. */
export function actAt(world: World, staging: ShotStaging, item: WorldItem, t: number, seconds: number): Act {
  const mark = markOf(item, staging);
  const now = placeAt(mark, t);
  const going = mark.action === "walk" || mark.action === "run";
  const [start, end] = [mark.start ?? 0, mark.end ?? 1];
  const set = (start > 0 ? gentle(((t - start) * seconds) / 0.35 + 0.5) : 1) * (end < 1 ? gentle(((end - t) * seconds) / 0.4 + 0.5) : 1);
  const blend = going ? (routeLength(mark) > 0.05 ? set : 0) : 1;
  const rest: Action = t > (start + end) / 2 ? (mark.then ?? "stand") : "stand";
  let { yaw } = now;
  let head: Act["head"] = [0, 0];
  const other = mark.look ? world.items.find((i) => i.id === mark.look) : null;
  if (other && other !== item) {
    const there = placeAt(markOf(other, staging), t).at;
    const flat = Math.hypot(there[0] - now.at[0], there[2] - now.at[2]);
    const side = wrap(deg(Math.atan2(there[0] - now.at[0], there[2] - now.at[2])) - yaw);
    // Standing people turn toward it with their whole body, walking people only with their head.
    const turned = mark.action === "sit" || rest === "sit" ? 0 : going ? side * (1 - blend) : side;
    yaw += turned;
    const up = there[1] + other.size[1] * (other.kind === "figure" ? 0.93 : 0.5) - (now.at[1] + item.size[1] * 0.93);
    head = [clamp(wrap(side - turned), -72, 72), clamp(deg(Math.atan2(up, Math.max(0.3, flat))), -40, 40)];
    if (Math.abs(wrap(side - turned)) > 125) head = [0, 0];
  }
  return { at: now.at, yaw, walked: now.walked, action: mark.action, rest, blend, head };
}

/** Who holds an item at this moment: the first holder until the hand-over, then the other one. */
export function holderOf(world: World, staging: ShotStaging, id: string, t: number): { who: string; next: string | null; share: number } | null {
  for (const item of world.items) {
    const mark = staging.cast[item.id];
    if (item.kind !== "figure" || mark?.carry !== id) continue;
    const next = mark.giveTo && world.items.some((i) => i.id === mark.giveTo && i.kind === "figure") ? mark.giveTo : null;
    return { who: item.id, next, share: next ? gentle((t - 0.45) / 0.15) : 0 };
  }
  return null;
}

/** The height someone stands at in this place: the top of the highest box there that is not above "below", or the ground. */
export function floorAt(world: World, x: number, z: number, below: number): number {
  return world.items.reduce((top, i) => {
    if (i.kind !== "box" || i.size[0] < 1 || i.size[2] < 1) return top;
    const [dx, , dz] = turn([x - i.at[0], 0, z - i.at[2]], -i.yaw);
    const high = i.at[1] + i.size[1];
    return Math.abs(dx) < i.size[0] / 2 && Math.abs(dz) < i.size[2] / 2 && high <= below && high > top ? high : top;
  }, 0);
}

export const defaultCamera = (): ShotCamera => ({
  keys: [{ t: 0, position: [0, 1.6, 7], target: [0, 1.2, 0], lens: 35 }],
  ease: "smooth",
  handheld: 0,
  fstop: 4,
  subject: null,
  link: "none",
  move: "static",
});

export const stagingOf = (world: World, shot: number): ShotStaging => world.shots[shot] ?? { camera: defaultCamera(), cast: {} };

/** How far the followed subject has moved since the start of the shot. */
function drift(world: World, staging: ShotStaging, t: number): V3 {
  const item = staging.camera.link === "none" ? null : world.items.find((i) => i.id === staging.camera.subject);
  if (!item) return [0, 0, 0];
  const mark = markOf(item, staging);
  return sub(placeAt(mark, t).at, mark.from);
}

type Track = (k: CameraKey) => number;

/** A smooth curve through the keys. "smooth" starts and stops gently, "linear" is already moving at the cut. */
function curve(keys: CameraKey[], read: Track, t: number, ease: ShotCamera["ease"]): number {
  const n = keys.length;
  if (t <= keys[0].t) return read(keys[0]);
  if (t >= keys[n - 1].t) return read(keys[n - 1]);
  const i = keys.findIndex((k, j) => j < n - 1 && t <= keys[j + 1].t);
  const slope = (j: number) => {
    const a = keys[Math.max(0, j - 1)];
    const b = keys[Math.min(n - 1, j + 1)];
    if (ease === "smooth" && (j === 0 || j === n - 1)) return 0;
    return (read(b) - read(a)) / Math.max(1e-6, b.t - a.t);
  };
  const [a, b] = [keys[i], keys[i + 1]];
  const h = Math.max(1e-6, b.t - a.t);
  const u = (t - a.t) / h;
  const [u2, u3] = [u * u, u * u * u];
  return (2 * u3 - 3 * u2 + 1) * read(a) + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * read(b) + (u3 - u2) * h * slope(i + 1);
}

export interface CameraPose {
  position: V3;
  target: V3;
  lens: number;
  roll: number;
}

/** Where the camera is at a moment of the shot. The same input always gives the same picture. */
export function cameraAt(world: World, staging: ShotStaging, t: number, seconds: number): CameraPose {
  const cam = staging.camera;
  const keys = cam.keys;
  const read = (part: "position" | "target", axis: 0 | 1 | 2) => curve(keys, (k) => k[part][axis], t, cam.ease);
  const moved = drift(world, staging, t);
  let position: V3 = [read("position", 0), read("position", 1), read("position", 2)];
  let target: V3 = [read("target", 0), read("target", 1), read("target", 2)];
  if (cam.link === "travel") position = add(position, moved);
  if (cam.link !== "none") target = add(target, moved);
  let roll = 0;
  if (cam.handheld > 0) {
    const s = t * seconds;
    const wave = (a: number, b: number, c: number) => Math.sin(s * a + c) * 0.6 + Math.sin(s * b + c * 2.7) * 0.4;
    const far = length(sub(target, position));
    const k = cam.handheld;
    position = add(position, [wave(2.1, 5.3, 0.4) * 0.035 * k, wave(2.9, 6.1, 1.9) * 0.03 * k, wave(1.7, 4.7, 3.1) * 0.02 * k]);
    target = add(target, [wave(1.9, 4.3, 5.2) * 0.012 * far * k, wave(2.3, 5.9, 0.9) * 0.01 * far * k, 0]);
    roll = wave(1.3, 3.7, 2.2) * 0.7 * k;
  }
  return { position, target, lens: curve(keys, (k) => k.lens, t, cam.ease), roll };
}

/** Saves the camera as it stands now. A key close to this moment is replaced. */
export function setKey(world: World, staging: ShotStaging, t: number, pose: Pick<CameraPose, "position" | "target" | "lens">): ShotCamera {
  const cam = staging.camera;
  const moved = drift(world, staging, t);
  const key: CameraKey = {
    t,
    position: cam.link === "travel" ? sub(pose.position, moved) : pose.position,
    target: cam.link !== "none" ? sub(pose.target, moved) : pose.target,
    lens: pose.lens,
  };
  const near = cam.keys.find((k) => Math.abs(k.t - t) < 0.03);
  if (near) key.t = near.t;
  const keys = [...cam.keys.filter((k) => k !== near), key].sort((a, b) => a.t - b.t);
  return { ...cam, keys, move: "custom" };
}

/** Builds a camera move from where the camera stands. Short shots move less, so the speed stays believable. */
export function makeMove(move: MoveId, start: CameraKey, seconds: number, amount = 1): CameraKey[] {
  const k = amount * clamp(seconds / 4, 0.4, 1.25);
  const { position: p, target: a, lens } = start;
  const away = sub(p, a);
  const dist = length(away);
  const right = unit(cross(scale(away, -1), [0, 1, 0]));
  const key = (t: number, position: V3, target: V3 = a, l = lens): CameraKey => ({ t, position, target, lens: l });
  const first = key(0, p);
  switch (move) {
    case "static":
      return [first];
    case "push":
      return [first, key(1, add(a, scale(away, 1 - 0.36 * Math.min(k, 1.6))))];
    case "pull":
      return [first, key(1, add(a, scale(away, 1 + 0.55 * k)))];
    case "truck": {
      const slide = scale(right, dist * 0.32 * k);
      return [key(0, sub(p, scale(slide, 0.5)), sub(a, scale(slide, 0.5))), key(1, add(p, scale(slide, 0.5)), add(a, scale(slide, 0.5)))];
    }
    case "orbit":
      return [0, 1 / 3, 2 / 3, 1].map((t) => key(t, add(a, turn(away, (t - 0.5) * 42 * k))));
    case "crane":
      return [first, key(1, add(p, add([0, dist * 0.5 * k, 0], scale(unit([away[0], 0, away[2]]), dist * 0.12 * k))))];
    case "drop":
      return [key(0, add(p, [0, dist * 0.5 * k, 0])), key(1, p)];
    case "pan":
      return [-0.5, 0.5].map((s, i) => key(i, p, add(p, turn(scale(away, -1), -26 * k * s))));
    case "tilt":
      return [key(0, p, sub(a, [0, dist * 0.3 * k, 0])), key(1, p)];
    case "zoomdolly": {
      const at = (t: number) => {
        const f = 1 + 0.55 * Math.min(k, 1.2) * t;
        return key(t, add(a, scale(away, f)), a, lens * f);
      };
      return [at(0), at(0.5), at(1)];
    }
  }
}

// --- Looking at a shot -----------------------------------------------------------------------------

export function basis(pose: Pick<CameraPose, "position" | "target">) {
  const forward = unit(sub(pose.target, pose.position));
  const side = cross(forward, [0, 1, 0]);
  const right = length(side) < 1e-3 ? ([1, 0, 0] as V3) : unit(side);
  return { forward, right, up: cross(right, forward) };
}

/** Where a point lands in the picture: -1 to 1 across and up. Null when it is behind the camera. */
export function project(pose: CameraPose, aspect: number, point: V3): { x: number; y: number; depth: number } | null {
  const { forward, right, up } = basis(pose);
  const d = sub(point, pose.position);
  const depth = dot(d, forward);
  if (depth <= 0.05) return null;
  const tall = Math.tan(rad(verticalFov(pose.lens, aspect)) / 2);
  return { x: dot(d, right) / depth / tall / aspect, y: dot(d, up) / depth / tall, depth };
}

const SOLID = new Set(["box", "wall", "column", "rock", "stairs", "house"]);

/** Distance along the ray at which it enters an item's box, or null. */
function hit(item: WorldItem, from: V3, dir: V3, reach: number, grow = 0): number | null {
  const o = turn(sub(from, item.at), -item.yaw);
  const d = turn(dir, -item.yaw);
  const lo: V3 = [-item.size[0] / 2 - grow, -grow, -item.size[2] / 2 - grow];
  const hi: V3 = [item.size[0] / 2 + grow, item.size[1] + grow, item.size[2] / 2 + grow];
  let near = 0;
  let far = reach;
  for (const i of [0, 1, 2] as const) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return null;
      continue;
    }
    const a = (lo[i] - o[i]) / d[i];
    const b = (hi[i] - o[i]) / d[i];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

export interface Problem {
  /** "fix" makes a shot unusable, "note" is worth a look. */
  level: "fix" | "note";
  text: string;
}

const headOf = (item: WorldItem, at: V3): V3 => add(at, [0, item.size[1] * 0.92, 0]);
const chestOf = (item: WorldItem, at: V3): V3 => add(at, [0, item.size[1] * 0.7, 0]);

/** Two people make a line between them. The camera should stay on one side of it from cut to cut. */
function sideOfLine(world: World, staging: ShotStaging, camera: V3): number {
  const people = world.items.filter((i) => i.kind === "figure").slice(0, 2);
  if (people.length < 2) return 0;
  const [a, b] = people.map((p) => markOf(p, staging).from);
  const s = (b[0] - a[0]) * (camera[2] - a[2]) - (b[2] - a[2]) * (camera[0] - a[0]);
  return Math.abs(s) < 0.4 * Math.hypot(b[0] - a[0], b[2] - a[2]) ? 0 : Math.sign(s);
}

/** What would spoil the shot, found by walking through it before anything is rendered. */
export function checkShot(world: World, staging: ShotStaging, seconds: number, aspect: number, previous?: ShotStaging | null): Problem[] {
  const out: Problem[] = [];
  const say = (level: Problem["level"], text: string) => {
    if (!out.some((p) => p.text === text)) out.push({ level, text });
  };
  const subject = world.items.find((i) => i.id === staging.camera.subject) ?? null;
  // The landscape makes room for saved cameras, so it only counts for the camera that is saved.
  const reachable = Object.values(world.shots).includes(staging) ? obstacles(world).filter((o) => Math.hypot(o.at[0] - staging.camera.keys[0].position[0], o.at[2] - staging.camera.keys[0].position[2]) < 60) : [];
  const solid = [...world.items.filter((i) => SOLID.has(i.kind) && !holderOf(world, staging, i.id, 0)), ...reachable];
  const steps = 24;
  let hidden = 0;
  let outside = 0;
  let turning = 0;
  let rushing = 0;
  let last: { pose: CameraPose; forward: V3 } | null = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pose = cameraAt(world, staging, t, seconds);
    const { forward } = basis(pose);
    if (pose.position[1] < 0.08) say("fix", "The camera goes into the ground.");
    for (const item of solid) {
      if (hit(item, pose.position, [0, 1, 0], 0, 0.05) !== null) say("fix", `The camera goes through ${item.name}.`);
    }
    const focus = subject ? chestOf(subject, placeAt(markOf(subject, staging), t).at) : pose.target;
    const reach = Math.max(0.3, length(sub(focus, pose.position)));
    if (subject) {
      const seen = project(pose, aspect, chestOf(subject, placeAt(markOf(subject, staging), t).at));
      const head = project(pose, aspect, headOf(subject, placeAt(markOf(subject, staging), t).at));
      const inside = [seen, head].some((p) => p && Math.abs(p.x) < 1 && Math.abs(p.y) < 1);
      if (!inside) outside++;
      const ray = unit(sub(focus, pose.position));
      if (inside && solid.some((o) => o !== subject && hit(o, pose.position, ray, reach - 0.4) !== null)) hidden++;
    }
    if (last) {
      const dt = seconds / steps;
      turning = Math.max(turning, deg(Math.acos(clamp(dot(forward, last.forward), -1, 1))) / dt);
      const slide = length(sub(pose.position, last.pose.position)) / dt;
      const with_ = staging.camera.link === "travel" ? length(sub(drift(world, staging, t), drift(world, staging, t - 1 / steps))) / dt : 0;
      rushing = Math.max(rushing, Math.max(0, slide - with_) / reach);
    }
    last = { pose, forward };
  }
  if (subject && outside > steps * 0.5) say("fix", `${subject.name} is outside the picture for most of the shot.`);
  else if (subject && outside > 0) say("note", `${subject.name} leaves the picture for part of the shot.`);
  if (subject && hidden > steps * 0.3) say("fix", `Something stands between the camera and ${subject.name}.`);
  if (turning > 40) say("note", `The camera turns quickly, ${Math.round(turning)}° a second. Fast turns can smear in the clip.`);
  if (rushing > 0.9) say("note", "The camera moves very fast for this distance. Slow it down or make the shot longer.");
  if (previous) {
    const now = cameraAt(world, staging, 0, seconds);
    const before = cameraAt(world, previous, 1, seconds);
    const [a, b] = [sideOfLine(world, staging, now.position), sideOfLine(world, previous, before.position)];
    if (a && b && a !== b) say("note", "The camera crosses the line between the two people since the last shot, so they swap sides.");
    if (subject && previous.camera.subject === subject.id) {
      const p = placeAt(markOf(subject, staging), 0).at;
      const [u, v] = [sub(now.position, p), sub(before.position, placeAt(markOf(subject, previous), 1).at)];
      const angle = deg(Math.acos(clamp(dot(unit([u[0], 0, u[2]]), unit([v[0], 0, v[2]])), -1, 1)));
      const size = (length(u) / now.lens) / Math.max(1e-6, length(v) / before.lens);
      if (angle < 25 && size > 0.7 && size < 1.43) say("note", "This looks almost the same as the last shot, so the cut will jump. Change the angle or the size.");
    }
  }
  return out;
}

const CLIP_WORDS: Record<MoveId, string> = {
  static: "The camera stays completely still",
  push: "The camera pushes in slowly",
  pull: "The camera pulls back slowly",
  truck: "The camera slides sideways",
  orbit: "The camera circles slowly around the subject",
  crane: "The camera rises and looks down",
  drop: "The camera sinks down to eye level",
  pan: "The camera pans slowly from a fixed spot",
  tilt: "The camera tilts up from a fixed spot",
  zoomdolly: "Dolly zoom, the subject keeps its size while the background grows",
};

/** The camera move in words for the video model, to go with the depth guide. */
export function cameraWords(staging: ShotStaging): string {
  const cam = staging.camera;
  const named = cam.move === "custom" ? (cam.keys.length > 1 ? "The camera moves smoothly" : CLIP_WORDS.static) : CLIP_WORDS[cam.move];
  const base = cam.link === "travel" ? (cam.move === "static" ? "The camera travels along with the subject" : `${named} while it travels along with the subject`) : named;
  return cam.handheld > 0.15 ? `${base === CLIP_WORDS.static ? "The camera holds its position" : base}, handheld with a slight natural shake.` : `${base}.`;
}

export const moveLabel = (cam: ShotCamera) => (cam.move === "custom" ? "Your own move" : MOVES[cam.move]);
