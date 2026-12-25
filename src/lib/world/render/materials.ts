import * as THREE from "three/webgpu";
import type { Surface } from "../types";
import { normalViewGeometry } from "three/tsl";
import { layered, noise, random } from "./noise";

/** Metres covered by one repeat of a surface. Geometry carries its texture position in metres. */
const TILE: Record<Surface, number> = { stone: 2.4, brick: 1.6, plaster: 3, wood: 1.6, metal: 1.5, cloth: 0.35, earth: 4, grass: 4, snow: 5, sand: 4, asphalt: 3, clay: 2 };
const SIZE = 512;

interface Pixel {
  color: [number, number, number];
  height: number;
  rough: number;
}
type Paint = (u: number, v: number) => Pixel;

const shade = (c: [number, number, number], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];
const blend = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Seamless layered noise over the tile. */
const n = (u: number, v: number, f: number, seed: number, octaves = 5) => layered(u * f, v * f, seed, octaves, f);

/** Rows of stones or bricks: distance to the joint and a number for each stone. */
function courses(u: number, v: number, across: number, rows: number, seed: number) {
  const row = Math.floor(v * rows);
  const x = u * across + (row % 2) * 0.5;
  const col = Math.floor(x) % across;
  const [fx, fy] = [x - Math.floor(x), v * rows - row];
  const edge = Math.min(Math.min(fx, 1 - fx) / across, Math.min(fy, 1 - fy) / rows);
  return { edge, id: noise(col * 7.3 + 0.5, row * 3.7 + 0.5, seed + 0.5) };
}

const PAINT: Record<Surface, Paint> = {
  stone: (u, v) => {
    const wobble = (n(u, v, 6, 3) - 0.5) * 0.03;
    const { edge, id } = courses(u + wobble, v + wobble, 3, 5, 11);
    const joint = step(0.004, 0.018, edge);
    const grain = n(u, v, 16, 5);
    const stain = n(u, v, 3, 9);
    const c = shade(blend([0.4, 0.385, 0.36], [0.3, 0.3, 0.3], id), 0.62 + grain * 0.55 + (stain - 0.5) * 0.45);
    return { color: shade(c, 0.42 + 0.58 * joint), height: joint * 0.7 + grain * 0.35 + id * 0.12, rough: 0.93 - stain * 0.22 };
  },
  brick: (u, v) => {
    const { edge, id } = courses(u, v, 4, 12, 21);
    const joint = step(0.003, 0.009, edge);
    const grain = n(u, v, 24, 6);
    const c = shade(blend([0.42, 0.19, 0.13], [0.3, 0.15, 0.11], id), 0.7 + grain * 0.6);
    return { color: blend([0.4, 0.37, 0.33], c, joint), height: joint * 0.8 + grain * 0.2, rough: 0.92 };
  },
  plaster: (u, v) => {
    const patch = n(u, v, 3, 2);
    const grain = n(u, v, 32, 8, 3);
    return { color: shade([0.63, 0.57, 0.48], 0.72 + patch * 0.42 + (grain - 0.5) * 0.12), height: patch * 0.5 + grain * 0.25, rough: 0.95 };
  },
  wood: (u, v) => {
    const plank = Math.floor(u * 6);
    const fx = u * 6 - plank;
    const id = noise(plank + 0.5, 0.5, 31.5);
    const joint = step(0.01, 0.05, Math.min(fx, 1 - fx));
    const fibre = layered(u * 48, v * 4 + id * 40, 4, 4, 0) * 0.7 + n(u, v, 8, 14) * 0.3;
    return { color: shade(blend([0.33, 0.215, 0.125], [0.24, 0.155, 0.095], id), (0.5 + fibre * 0.95) * (0.35 + 0.65 * joint)), height: joint * 0.6 + fibre * 0.4, rough: 0.62 + fibre * 0.25 };
  },
  metal: (u, v) => {
    const wear = n(u, v, 5, 7);
    const scratch = n(u, v, 40, 3, 2);
    return { color: shade([0.42, 0.42, 0.43], 0.65 + wear * 0.6), height: wear * 0.4 + scratch * 0.12, rough: 0.26 + wear * 0.35 };
  },
  cloth: (u, v) => {
    const weave = 0.5 + 0.25 * (Math.sin(u * Math.PI * 2 * 48) * Math.sign(Math.sin(v * Math.PI * 2 * 24)) + Math.sin(v * Math.PI * 2 * 48));
    const worn = n(u, v, 4, 12);
    return { color: shade([0.3, 0.29, 0.28], 0.7 + weave * 0.25 + worn * 0.35), height: weave * 0.4 + worn * 0.4, rough: 0.97 };
  },
  earth: (u, v) => {
    const big = n(u, v, 4, 1);
    const crumbs = n(u, v, 32, 2, 4);
    return { color: shade(blend([0.21, 0.155, 0.105], [0.3, 0.245, 0.18], big), 0.6 + crumbs * 0.8), height: big * 0.6 + crumbs * 0.6, rough: 0.96 };
  },
  grass: (u, v) => {
    const big = n(u, v, 4, 5);
    const blades = layered(u * 96, v * 40, 3, 3, 0) * 0.5 + n(u, v, 48, 4, 3) * 0.5;
    return { color: shade(blend([0.115, 0.145, 0.05], [0.215, 0.2, 0.095], big), 0.45 + blades * 1.1), height: blades, rough: 0.95 };
  },
  snow: (u, v) => {
    const drift = n(u, v, 3, 8);
    const grain = n(u, v, 48, 9, 3);
    return { color: shade([0.83, 0.86, 0.9], 0.9 + drift * 0.14), height: drift * 0.9 + grain * 0.1, rough: 0.72 };
  },
  sand: (u, v) => {
    const ripple = 0.5 + 0.5 * Math.sin((v * 14 + n(u, v, 3, 4) * 2.4) * Math.PI * 2);
    const grain = n(u, v, 64, 6, 2);
    return { color: shade([0.56, 0.45, 0.3], 0.78 + ripple * 0.1 + grain * 0.26), height: ripple * 0.5 + grain * 0.2, rough: 0.94 };
  },
  asphalt: (u, v) => {
    const grain = n(u, v, 64, 3, 3);
    const wet = step(0.52, 0.66, n(u, v, 3, 6));
    return { color: shade([0.12, 0.12, 0.125], (0.6 + grain * 0.8) * (1 - wet * 0.35)), height: grain * 0.4 * (1 - wet), rough: 0.9 - wet * 0.65 };
  },
  clay: (u, v) => ({ color: [0.5, 0.49, 0.47], height: n(u, v, 6, 2) * 0.2, rough: 0.85 }),
};

const RELIEF: Record<Surface, number> = { stone: 1, brick: 0.9, plaster: 0.35, wood: 0.55, metal: 0.15, cloth: 0.3, earth: 1, grass: 0.9, snow: 0.6, sand: 0.45, asphalt: 0.4, clay: 0.15 };

interface Maps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}
const cache = new Map<Surface, Maps>();

function mapsOf(surface: Surface): Maps {
  const saved = cache.get(surface);
  if (saved) return saved;
  const color = new Uint8Array(SIZE * SIZE * 4);
  const rough = new Uint8Array(SIZE * SIZE * 4);
  const normal = new Uint8Array(SIZE * SIZE * 4);
  const height = new Float32Array(SIZE * SIZE);
  const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const p = PAINT[surface](x / SIZE, y / SIZE);
      height[i] = p.height;
      // The colours above are linear light, and the texture is stored for the screen.
      for (let c = 0; c < 3; c++) color[i * 4 + c] = byte(Math.pow(Math.max(0, p.color[c]), 1 / 2.2));
      color[i * 4 + 3] = 255;
      rough.set([255, byte(p.rough), 0, 255], i * 4);
    }
  const pixels = SIZE / TILE[surface];
  const k = (RELIEF[surface] * 0.03 * pixels) / 2;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const at = (dx: number, dy: number) => height[((y + dy + SIZE) % SIZE) * SIZE + ((x + dx + SIZE) % SIZE)];
      const [gx, gy] = [(at(-1, 0) - at(1, 0)) * k, (at(0, -1) - at(0, 1)) * k];
      const l = Math.hypot(gx, gy, 1);
      normal.set([byte(gx / l / 2 + 0.5), byte(gy / l / 2 + 0.5), byte(1 / l / 2 + 0.5), 255], (y * SIZE + x) * 4);
    }
  const make = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / TILE[surface]);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const maps = { map: make(color, true), normalMap: make(normal, false), roughnessMap: make(rough, false) };
  cache.set(surface, maps);
  return maps;
}

/** The average colour of a surface, as linear light. */
export function meanColor(surface: Surface): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 1024; i++) {
    const { color } = PAINT[surface](((i * 0.618034) % 1), ((i * 0.414214) % 1));
    for (let c = 0; c < 3; c++) sum[c] += color[c] / 1024;
  }
  return sum;
}

export function surfaceMaterial(surface: Surface, tint: string | null, more: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const color = new THREE.Color(0xffffff);
  if (tint) {
    // A tint replaces the colour of the surface but keeps its light and dark parts.
    const [r, g, b] = meanColor(surface);
    color.set(tint);
    color.setRGB(Math.min(8, color.r / r), Math.min(8, color.g / g), Math.min(8, color.b / b));
  }
  return new THREE.MeshStandardMaterial({ ...mapsOf(surface), color, metalness: surface === "metal" ? 1 : 0, roughness: 1, ...more });
}

/** Leaves, needles and grass. Both sides take the light of the whole plant, so none of them turn black. */
export function leafMaterial(color: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  m.normalNode = normalViewGeometry;
  return m as unknown as THREE.MeshStandardMaterial;
}

/** Pebbles, tufts and litter, so the ground doesn't read as a flat sheet. */
export const LITTER: Record<Surface, { count: number; size: number; tint: string | null; as: Surface; grass: boolean }> = {
  stone: { count: 260, size: 0.05, tint: null, as: "stone", grass: false },
  brick: { count: 200, size: 0.05, tint: null, as: "stone", grass: false },
  plaster: { count: 0, size: 0, tint: null, as: "stone", grass: false },
  wood: { count: 0, size: 0, tint: null, as: "wood", grass: false },
  metal: { count: 0, size: 0, tint: null, as: "metal", grass: false },
  cloth: { count: 0, size: 0, tint: null, as: "cloth", grass: false },
  earth: { count: 1300, size: 0.07, tint: null, as: "stone", grass: true },
  grass: { count: 350, size: 0.08, tint: null, as: "stone", grass: true },
  snow: { count: 160, size: 0.09, tint: null, as: "stone", grass: false },
  sand: { count: 500, size: 0.05, tint: null, as: "stone", grass: false },
  asphalt: { count: 220, size: 0.025, tint: null, as: "stone", grass: false },
  clay: { count: 0, size: 0, tint: null, as: "clay", grass: false },
};
export { random };
