import { add, cameraAt, checkShot, markOf, makeMove, placeAt, scale, turn, verticalFov, type Problem } from "./camera";
import type { MoveId, ShotCamera, ShotStaging, V3, World, WorldItem } from "./types";

/**
 * Virtual directors. Each one is a way of covering a scene: which lenses, how close, how high and how the
 * camera moves. They read the set and the words of the shot, and every idea is checked before it is shown.
 */
export const SIZES = { vista: 7, wide: 3, full: 1.3, medium: 0.66, close: 0.36, detail: 0.2 } as const;
export type Size = keyof typeof SIZES;
export const SIZE_NAMES: Record<Size, string> = { vista: "Vista", wide: "Wide", full: "Full figure", medium: "Medium", close: "Close-up", detail: "Extreme close-up" };

interface Setup {
  size: Size;
  /** Around the subject, 0 is in front of the face and 180 is behind the back. */
  angle: number;
  /** Camera height as a share of the subject's height. */
  height: number;
  lens: number;
  move: MoveId;
  fstop: number;
  handheld?: number;
  travel?: boolean;
}

const s = (size: Size, angle: number, height: number, lens: number, move: MoveId, fstop: number, more: Partial<Setup> = {}): Setup => ({ size, angle, height, lens, move, fstop, ...more });

export const DIRECTORS = {
  classical: {
    name: "Classical",
    about: "Clear coverage at eye level. Wide, then closer, with slow moves.",
    setups: [s("wide", 35, 0.9, 35, "push", 5.6), s("full", -30, 0.85, 40, "static", 5.6), s("medium", 25, 0.92, 50, "push", 2.8), s("medium", -40, 0.92, 50, "truck", 2.8), s("close", 22, 0.95, 85, "static", 2), s("full", 155, 0.95, 35, "push", 4)],
  },
  epic: {
    name: "Epic",
    about: "People against huge places. Wide lenses, low hero angles and rising cameras.",
    setups: [s("vista", 160, 1.6, 24, "crane", 8), s("wide", 25, 0.25, 24, "push", 8), s("vista", 40, 2.2, 28, "drop", 8), s("full", 170, 0.5, 24, "push", 5.6, { travel: true }), s("medium", 20, 0.55, 35, "orbit", 4), s("close", 30, 0.85, 65, "push", 2.8)],
  },
  kinetic: {
    name: "Kinetic",
    about: "The camera is in the action. Handheld, close to people, always travelling.",
    setups: [s("full", 165, 0.75, 24, "static", 4, { handheld: 0.7, travel: true }), s("medium", 35, 0.8, 28, "static", 4, { handheld: 0.8, travel: true }), s("full", 90, 0.5, 28, "truck", 4, { handheld: 0.5, travel: true }), s("close", -25, 0.95, 40, "push", 2.8, { handheld: 0.7 }), s("wide", 50, 0.2, 21, "push", 5.6, { handheld: 0.4 }), s("medium", 10, 0.6, 24, "pull", 4, { handheld: 0.6, travel: true })],
  },
  patient: {
    name: "Patient",
    about: "Long, quiet frames. The camera waits and lets people move through the picture.",
    setups: [s("wide", 0, 0.8, 40, "static", 8), s("vista", 90, 0.9, 50, "static", 8), s("full", 180, 0.85, 40, "static", 5.6), s("medium", 90, 0.92, 65, "static", 4), s("close", 0, 0.94, 65, "push", 2.8), s("wide", 135, 1.1, 35, "truck", 8)],
  },
  intimate: {
    name: "Intimate",
    about: "Faces and small gestures. Long lenses and a soft background.",
    setups: [s("close", 30, 0.95, 85, "push", 1.8), s("detail", 12, 0.95, 100, "static", 2), s("medium", -35, 0.92, 65, "truck", 2), s("close", -70, 0.96, 85, "static", 1.8), s("medium", 150, 1.0, 50, "push", 2), s("full", 30, 0.85, 65, "push", 2.8)],
  },
  suspense: {
    name: "Suspense",
    about: "Something is wrong. Views from behind and above, and creeping moves.",
    setups: [s("full", 180, 1.0, 35, "push", 4), s("wide", 145, 2.6, 28, "push", 5.6), s("close", 8, 0.9, 50, "zoomdolly", 2.8), s("medium", -150, 0.7, 40, "truck", 2.8), s("wide", 15, 0.12, 24, "static", 5.6), s("close", 40, 0.88, 75, "push", 2)],
  },
} as const satisfies Record<string, { name: string; about: string; setups: Setup[] }>;
export type DirectorId = keyof typeof DIRECTORS;

export interface ShotText {
  n: number;
  seconds: number;
  scene: string;
  action: string;
}

export interface Suggestion {
  label: string;
  staging: ShotStaging;
  problems: Problem[];
}

/** What the words of the shot ask for. */
function wants(shot: ShotText) {
  const text = `${shot.scene} ${shot.action}`.toLowerCase();
  const size: Size | null = /\bextreme close|\beyes?\b.*\bfill|\bdetail\b/.test(text)
    ? "detail"
    : /close[- ]?up|\bon (his|her|their) face|\bportrait\b/.test(text)
      ? "close"
      : /\bmedium shot|waist[- ]up/.test(text)
        ? "medium"
        : /\bvista|aerial|panorama|\btiny figure|far away|establishing/.test(text)
          ? "vista"
          : /\bwide\b|long shot|landscape/.test(text)
            ? "wide"
            : null;
  return {
    size,
    behind: /from behind|\bhis back\b|\bher back\b|over (his|her|the) shoulder/.test(text),
    profile: /\bprofile\b|from the side|side view/.test(text),
    low: /low angle|from below|\blow behind\b/.test(text),
    high: /high angle|from above|overhead|bird'?s[- ]eye/.test(text),
    moving: /\b(walk|run|stride|sprint|march|ride|chase|flee)(s|es|ing)?\b/.test(text),
  };
}

function build(world: World, subject: WorldItem, cast: ShotStaging["cast"], setup: Setup, mirror: boolean, shot: ShotText, aspect: number): ShotStaging {
  const mark = cast[subject.id] ?? markOf(subject);
  const { at, yaw } = placeAt(mark, 0);
  const tall = subject.size[1];
  const aim: V3 = add(at, [0, tall * { vista: 0.8, wide: 0.6, full: 0.5, medium: 0.76, close: 0.9, detail: 0.93 }[setup.size], 0]);
  const seen = SIZES[setup.size] * tall;
  // In a tall film the width runs out first in wide pictures, so the vertical size stays the measure.
  const distance = seen / 2 / Math.tan((verticalFov(setup.lens, aspect) * Math.PI) / 360);
  const away = turn([0, 0, 1], yaw + (mirror ? -setup.angle : setup.angle));
  const position: V3 = add([at[0], Math.max(0.15, at[1] + tall * setup.height), at[2]], scale(away, distance));
  const walks = Math.hypot(mark.to[0] - mark.from[0], mark.to[2] - mark.from[2]) > 0.3;
  const start = { t: 0, position, target: aim, lens: setup.lens };
  const camera: ShotCamera = {
    keys: makeMove(setup.move, start, shot.seconds),
    ease: "smooth",
    handheld: setup.handheld ?? 0,
    fstop: setup.fstop,
    subject: subject.id,
    link: walks ? (setup.travel ? "travel" : setup.move === "pan" ? "none" : "watch") : "none",
    move: setup.move,
  };
  return { camera, cast };
}

function describe(setup: Setup, mirror: boolean): string {
  const a = Math.abs(setup.angle);
  const from = a >= 135 ? "from behind" : a >= 70 ? "from the side" : a >= 15 ? (mirror !== setup.angle < 0 ? "front left" : "front right") : "from the front";
  const high = setup.height > 1.4 ? ", high" : setup.height < 0.4 ? ", low" : "";
  return `${SIZE_NAMES[setup.size]} ${from}${high}, ${setup.lens} mm`;
}

/** The best camera setups of one director for one shot. The previous shot counts, so the cut works too. */
export function suggest(world: World, director: DirectorId, shot: ShotText, aspect: number, previous: ShotStaging | null, count = 3): Suggestion[] {
  const current = world.shots[shot.n];
  const subject =
    world.items.find((i) => i.id === current?.camera.subject) ??
    world.items.find((i) => i.kind === "figure") ??
    world.items.find((i) => i.kind === "model") ??
    world.items[0];
  if (!subject) return [];
  const ask = wants(shot);
  const cast = current?.cast ?? {};
  const ideas = DIRECTORS[director].setups.flatMap((base, order) =>
    [false, true].map((mirror) => {
      const setup: Setup = { ...base };
      // The words of the shot win over the director's habits.
      if (ask.size) setup.size = ask.size;
      if (ask.behind && Math.abs(setup.angle) < 135) setup.angle = 165;
      if (ask.profile) setup.angle = 90;
      if (ask.low) setup.height = Math.min(setup.height, 0.3);
      if (ask.high) setup.height = Math.max(setup.height, 2);
      if (ask.size === "close" || ask.size === "detail") setup.lens = Math.max(setup.lens, 65);
      const staging = build(world, subject, cast, setup, mirror, shot, aspect);
      const problems = checkShot(world, staging, shot.seconds, aspect, previous);
      const cost = problems.reduce((n, p) => n + (p.level === "fix" ? 10 : 2), 0) + ((order + shot.n - 1) % DIRECTORS[director].setups.length) * 0.5 + (mirror ? 0.2 : 0) + (ask.moving && !setup.travel ? 0.8 : 0);
      return { label: describe(setup, mirror), staging, problems, cost, setup };
    })
  );
  ideas.sort((a, b) => a.cost - b.cost);
  const picked: typeof ideas = [];
  for (const idea of ideas) {
    const same = picked.some((p) => (p.setup.size === idea.setup.size && Math.abs(p.setup.angle) === Math.abs(idea.setup.angle)) || p.label === idea.label);
    if (!same) picked.push(idea);
    if (picked.length === count) break;
  }
  for (const idea of ideas) if (picked.length < count && !picked.includes(idea)) picked.push(idea);
  return picked.map(({ label, staging, problems }) => ({ label, staging, problems }));
}

/** Places a camera for every shot of the film, one after the other, so each cut is checked against the last. */
export function directFilm(world: World, director: DirectorId, shots: ShotText[], aspect: number): World {
  let next = world;
  let previous: ShotStaging | null = null;
  for (const shot of shots) {
    const best: ShotStaging | undefined = suggest(next, director, shot, aspect, previous, 1)[0]?.staging;
    if (!best) continue;
    next = { ...next, shots: { ...next.shots, [shot.n]: best } };
    previous = best;
  }
  return next;
}

export { cameraAt };
