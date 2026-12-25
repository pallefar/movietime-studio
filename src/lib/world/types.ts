/**
 * The 3D set of a Shot Lab film. One set serves every shot, so a wall or a bridge stays where it is
 * from shot to shot. Each shot adds its own camera and the marks its people walk between.
 * Metres, Y up. An item's "at" is the middle of its foot. Yaw 0 faces +Z, in degrees.
 */
export type V3 = [number, number, number];

export const KINDS = ["figure", "box", "wall", "column", "arch", "stairs", "house", "rock", "tree", "hills", "water", "fire", "model"] as const;
export type Kind = (typeof KINDS)[number];

export const SURFACES = ["stone", "brick", "plaster", "wood", "metal", "cloth", "earth", "grass", "snow", "sand", "asphalt", "clay"] as const;
export type Surface = (typeof SURFACES)[number];

export const ACTIONS = ["stand", "walk", "run", "sit", "kneel", "raise", "talk", "reach"] as const;
export type Action = (typeof ACTIONS)[number];

export const SKIES = ["day", "golden", "dusk", "night", "overcast"] as const;
export type SkyMood = (typeof SKIES)[number];

/** What lies around the set on every side, up to the horizon. */
export const AROUNDS = ["none", "fields", "forest", "mountains", "town", "city", "sea"] as const;
export type Around = (typeof AROUNDS)[number];

export const OUTFITS = ["plain", "cloak", "robe"] as const;

export interface WorldItem {
  id: string;
  kind: Kind;
  name: string;
  at: V3;
  size: V3;
  yaw: number;
  surface: Surface;
  /** Tints the surface, as #rrggbb. */
  color: string | null;
  outfit?: (typeof OUTFITS)[number];
  /** A .glb in the film's folder, for kind "model". */
  file?: string | null;
}

export interface Mark {
  from: V3;
  to: V3;
  yaw: number;
  action: Action;
  /** Points to pass on the way. The path bends smoothly through them. */
  via?: V3[];
  /** Shares of the shot at which they set off and arrive. Left out, they are on their way for the whole shot. */
  start?: number;
  end?: number;
  /** What they do once they have arrived. */
  then?: Action;
  /** The item they look at. */
  look?: string | null;
  /** The item they hold, and who they hand it to halfway through the shot. */
  carry?: string | null;
  giveTo?: string | null;
}

export interface CameraKey {
  /** Share of the shot, 0 to 1. */
  t: number;
  position: V3;
  target: V3;
  /** Focal length on a full-frame sensor. */
  lens: number;
}

export interface ShotCamera {
  keys: CameraKey[];
  ease: "smooth" | "linear";
  /** 0 is a tripod, 1 is a running operator. */
  handheld: number;
  fstop: number;
  subject: string | null;
  /** "watch" keeps the subject framed as it moves, "travel" moves the camera along with it. */
  link: "none" | "watch" | "travel";
  move: MoveId | "custom";
}

export const MOVES = {
  static: "Locked off",
  push: "Push in",
  pull: "Pull out",
  truck: "Slide sideways",
  orbit: "Orbit",
  crane: "Crane up",
  drop: "Crane down",
  pan: "Pan",
  tilt: "Tilt up",
  zoomdolly: "Dolly zoom",
} as const;
export type MoveId = keyof typeof MOVES;

export interface ShotStaging {
  camera: ShotCamera;
  cast: Record<string, Mark>;
}

export interface WorldLight {
  mood: SkyMood;
  /** Where the sun or moon stands, in degrees around the set. */
  azimuth: number;
  /** Mist, 0 to 1. */
  haze: number;
  exposure: number;
}

export interface World {
  version: 1;
  name: string;
  ground: Surface;
  around?: Around;
  light: WorldLight;
  items: WorldItem[];
  shots: Record<string, ShotStaging>;
}

export const FPS = 24;
/** LTX needs 8 x k + 1 frames, so a clip is made a little longer than the shot and trimmed in the cut. */
export const clipFrames = (seconds: number) => Math.ceil((Math.round(seconds * FPS) - 1) / 8) * 8 + 1;
