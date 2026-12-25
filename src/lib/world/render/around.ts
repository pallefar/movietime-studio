import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { AROUND_PLAN, atSea, landRise, sunLine, type Spot } from "../around";
import type { Around, SkyMood, Surface, V3, WorldLight } from "../types";
import { block, boulder, boxMap, treeShape } from "./build";
import { leafMaterial, meanColor, surfaceMaterial } from "./materials";
import { layered, noise, random } from "./noise";

/** Parts of a building by the material they are made of. */
type Parts = Partial<Record<"wall" | "roof" | "trim" | "glass" | "facade", THREE.BufferGeometry>>;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  return g;
};

/** A house with a pitched roof, chimney, door and set-in windows. Its front looks to +Z. */
export function houseParts(size: V3, seed: number): Parts {
  const [w, h, d] = size;
  const rnd = random(seed);
  const rise = Math.min(h * 0.45, d * (0.32 + rnd() * 0.16));
  const eaves = h - rise;
  const floors = Math.max(1, Math.round(eaves / 2.7));
  const story = eaves / floors;
  const over = 0.35;
  const wall = [block(w, eaves, d, 0.03)];
  // The two gable ends close the space under the roof.
  const gable = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  for (const side of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(gable, { depth: 0.2, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(side > 0 ? w / 2 - 0.2 : -w / 2, eaves, 0);
    wall.push(g);
  }
  const roof: THREE.BufferGeometry[] = [];
  const slope = Math.atan2(rise, d / 2);
  const long = Math.hypot(rise, d / 2) + over;
  for (const side of [-1, 1]) {
    // Rows of tiles, each lying a little over the next.
    const rows = Math.max(4, Math.round(long / 0.42));
    for (let i = 0; i < rows; i++) {
      const g = new THREE.BoxGeometry(w + over * 2, 0.05, long / rows + 0.07);
      g.rotateX(0.05);
      g.translate(0, 0.07, (long / rows) * (i + 0.5));
      g.rotateX(slope);
      if (side < 0) g.rotateY(Math.PI);
      g.translate(0, h, 0);
      roof.push(g);
    }
  }
  const trim: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const chimney = (rnd() - 0.5) * w * 0.6;
  wall.push(box(0.75, rise + 0.7, 0.75, chimney, eaves, -d * 0.16));
  const opening = (x: number, y: number, ww: number, hh: number, z: number, back: boolean, door: boolean) => {
    const s = back ? -1 : 1;
    const put = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry) => list.push(g);
    put(door ? trim : glass, box(ww, hh, 0.04, x, y, z + s * 0.01));
    put(trim, box(0.11, hh + 0.12, 0.14, x - ww / 2, y - 0.02, z + s * 0.04));
    put(trim, box(0.11, hh + 0.12, 0.14, x + ww / 2, y - 0.02, z + s * 0.04));
    put(trim, box(ww + 0.3, 0.13, 0.2, x, y + hh, z + s * 0.05));
    if (door) return void put(trim, box(ww + 0.5, 0.16, 0.6, x, 0, z + s * 0.3));
    put(trim, box(ww + 0.3, 0.09, 0.26, x, y - 0.07, z + s * 0.08));
    put(trim, box(0.05, hh, 0.07, x, y, z + s * 0.03));
    put(trim, box(ww, 0.05, 0.07, x, y + hh * 0.6, z + s * 0.03));
  };
  const across = Math.max(1, Math.floor((w - 0.8) / 2.3));
  const doorAt = Math.floor(rnd() * across);
  for (const back of [false, true])
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < across; i++) {
        const x = (i + 0.5 - across / 2) * ((w - 0.6) / across);
        const door = !back && f === 0 && i === doorAt;
        opening(x, door ? 0.12 : f * story + story * 0.34, door ? 1.05 : 0.95, door ? Math.min(2.15, story - 0.4) : story * 0.47, (back ? -1 : 1) * (d / 2), back, door);
      }
  const flat = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
  return { wall: boxMap(flat(wall)), roof: boxMap(flat(roof)), trim: boxMap(flat(trim)), glass: boxMap(flat(glass)) };
}

/** A city building: a shop floor, storeys of windows and a roof with machines on it. */
function towerParts(size: V3, seed: number): Parts {
  const [w, h, d] = size;
  const rnd = random(seed);
  const facade: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const floor = 3.4;
  const total = Math.max(3, Math.round(h / floor));
  let [y, ww, dd] = [0, w, d];
  const steps = total > 12 ? 2 + Math.floor(rnd() * 2) : 1;
  for (let i = 0; i < steps; i++) {
    const high = (i === steps - 1 ? total - y / floor : Math.max(2, Math.round((total / steps) * (0.8 + rnd() * 0.4)))) * floor;
    if (high <= 0) break;
    facade.push(box(ww, high, dd, 0, y, 0));
    y += high;
    trim.push(box(ww + 0.5, 0.5, dd + 0.5, 0, y - 0.2, 0));
    trim.push(box(ww + 0.35, 0.28, dd + 0.35, 0, y - high + 4.1, 0));
    ww *= 0.72 + rnd() * 0.16;
    dd *= 0.72 + rnd() * 0.16;
  }
  for (let i = 0; i < 4; i++) trim.push(box(1 + rnd() * 2, 0.8 + rnd() * 1.8, 1 + rnd() * 2, (rnd() - 0.5) * ww * 0.6, y, (rnd() - 0.5) * dd * 0.6));
  const flat = (list: THREE.BufferGeometry[]) => boxMap(mergeGeometries(list.map((g) => g.toNonIndexed())));
  return { facade: flat(facade), trim: flat(trim) };
}

/** Walls full of windows: 8 by 8 windows on one tile, some of them lit after dark. */
function facadeMaterial(tone: number, dark: boolean): THREE.MeshStandardMaterial {
  const [n, cell] = [8, 64];
  const px = n * cell;
  const color = new Uint8Array(px * px * 4);
  const rough = new Uint8Array(px * px * 4);
  const light = new Uint8Array(px * px * 4);
  const walls = [[0.42, 0.37, 0.31], [0.3, 0.17, 0.13], [0.46, 0.45, 0.43], [0.2, 0.21, 0.23]][tone % 4];
  const wide = tone % 4 === 3 ? 0.05 : 0.2;
  const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
      const [u, v] = [(x % cell) / cell, (y % cell) / cell];
      const pane = u > wide && u < 1 - wide && v > 0.26 && v < 0.86;
      const bar = Math.abs(u - 0.5) < 0.02 || Math.abs(v - 0.62) < 0.012;
      const id = noise(cx * 5.1 + 0.5, cy * 3.3 + 0.5, tone + 0.5);
      const grime = layered((x / px) * 8, (y / px) * 8, tone, 4, 8);
      const i = (y * px + x) * 4;
      const blind = pane && v > 0.86 - id * 0.35;
      const c = pane && !bar ? (blind ? [0.36, 0.34, 0.3] : [0.035, 0.05, 0.06]) : walls.map((k) => k * (0.65 + grime * 0.6) * (v < 0.26 && v > 0.22 ? 0.6 : 1));
      for (let k = 0; k < 3; k++) color[i + k] = byte(Math.pow(c[k], 1 / 2.2));
      color[i + 3] = 255;
      rough.set([255, pane && !blind ? 18 : 225, 0, 255], i);
      const on = pane && !bar && id > 0.58;
      light.set(on ? [255, 196, 122, 255] : [0, 0, 0, 255], i);
    }
  const make = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(data, px, px, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / (n * 2.4), 1 / (n * 3.4));
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: make(color, true),
    roughnessMap: make(rough, false),
    roughness: 1,
    ...(dark ? { emissiveMap: make(light, true), emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.9 } : {}),
  });
}

const isDark = (mood: SkyMood) => mood === "night" || mood === "dusk";
export const glassMaterial = (mood: SkyMood) =>
  new THREE.MeshStandardMaterial({ color: "#0c1216", roughness: 0.07, metalness: 0, ...(isDark(mood) ? { emissive: new THREE.Color("#ffb45e"), emissiveIntensity: 0.55 } : {}) });

const WALLS: Array<[Surface, string | null]> = [["plaster", null], ["brick", null], ["stone", null], ["plaster", "#8a6a4a"], ["plaster", "#7d8478"], ["brick", "#5b3a30"]];
const ROOFS = ["#5a2f22", "#33353a", "#4a3a2e"];

export function houseMaterials(seed: number, mood: SkyMood, wall?: THREE.Material): Record<keyof Parts, THREE.Material> {
  const [surface, tint] = WALLS[seed % WALLS.length];
  return {
    wall: wall ?? surfaceMaterial(surface, tint),
    roof: surfaceMaterial("clay", ROOFS[seed % ROOFS.length], { roughness: 0.8 }),
    trim: surfaceMaterial("wood", seed % 2 ? "#3a2c22" : null),
    glass: glassMaterial(mood),
    facade: surfaceMaterial("plaster", null),
  };
}

/** A pine: whorls of drooping branches full of needles, thinner toward the top. */
function pineShape(seed: number): { wood: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const rnd = random(seed);
  const trunk = new THREE.CylinderGeometry(0.03, 0.17, 1, 8, 1);
  trunk.scale(1, 11.6, 1);
  trunk.translate(0, 5.6, 0);
  const pos: number[] = [];
  const nor: number[] = [];
  const tri = (a: V3, b: V3, c: V3, n: V3) => {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) nor.push(...n);
  };
  for (let y = 1.5; y < 11.8; y += 0.27 + rnd() * 0.1) {
    const share = (y - 1.5) / 10.4;
    const reach = (1 - Math.pow(share, 1.15)) * 2.1 + 0.16;
    const arms = 9 + Math.floor(rnd() * 4);
    const turn = rnd() * 7;
    for (let i = 0; i < arms; i++) {
      const a = turn + (i / arms) * Math.PI * 2 + rnd() * 0.3;
      const l = reach * (0.72 + rnd() * 0.42);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const at = (k: number, side: number, drop = 0): V3 => [c * l * k - s * side, y - l * (0.32 * k * k) + 0.12 * k - drop, s * l * k + c * side];
      const n: V3 = [c * 0.6, 0.75, s * 0.6];
      const twigs = 9;
      for (let k = 0; k < twigs; k++) {
        const [t0, t1] = [k / twigs, (k + 1.35) / twigs];
        const wide = l * 0.42 * (1 - t0 * 0.72) * (0.7 + rnd() * 0.6);
        for (const side of [-1, 1]) tri(at(t0, 0), at(Math.min(1, t0 + 0.09), 0), at(Math.min(1.05, t1 + 0.09), side * wide, 0.05 + rnd() * 0.12), n);
      }
      tri(at(0.8, -0.05), at(0.8, 0.05), at(1.1, 0, 0.03), n);
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  crown.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  crown.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return { wood: boxMap(trunk), crown };
}

/** Real size of each shape before it is stretched to its place. */
const PINE: V3 = [4.4, 12, 4.4];
const LEAFY: V3 = [7, 10, 7];
const HOUSES: V3[] = [[10.4, 6.6, 8.6], [10.4, 8.4, 8.8], [10.4, 7.4, 9.2], [10.4, 9.2, 8.4], [10.4, 7.8, 9], [10.4, 6.9, 8.2]];
const TOWERS: V3[] = [[20, 17, 17.5], [20, 24, 17.5], [20, 34, 17.5], [20, 48, 17.5], [20, 68, 17.5], [20, 88, 17.5]];

/** The whole landscape, drawn as a few shapes repeated many times. */
export function buildLandscape(spots: Spot[], mood: SkyMood): THREE.Group {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const lay = (geometry: THREE.BufferGeometry | undefined, material: THREE.Material, list: Spot[], real: V3, tones?: string[]) => {
    if (!geometry || list.length === 0) return;
    const m = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((s, i) => {
      dummy.position.set(...s.at);
      dummy.rotation.y = (s.yaw * Math.PI) / 180;
      dummy.scale.set(s.size[0] / real[0], s.size[1] / real[1], s.size[2] / real[2]);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (tones) m.setColorAt(i, color.set(tones[s.look % tones.length]).multiplyScalar(0.8 + (s.look % 37) / 92));
    });
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  };
  const of = (kind: Spot["kind"]) => spots.filter((s) => s.kind === kind);
  const bark = () => surfaceMaterial("earth", "#3d352c");
  const leaf = () => leafMaterial("#ffffff");
  for (let v = 0; v < 3; v++) {
    const pines = of("pine").filter((s) => s.look % 3 === v);
    if (pines.length > 0) {
      const { wood, crown } = pineShape(v * 91 + 5);
      lay(wood, bark(), pines, PINE);
      lay(crown, leaf(), pines, PINE, ["#2c4224", "#344e2b", "#3b4d2d", "#273d28"]);
    }
    const leafy = of("leafy").filter((s) => s.look % 3 === v);
    if (leafy.length > 0) {
      const { wood, crown } = treeShape(v * 57 + 11, LEAFY[0], LEAFY[1], 60, 1.7);
      lay(wood, bark(), leafy, LEAFY);
      lay(crown, leaf(), leafy, LEAFY, ["#3c4d1f", "#4a5a24", "#334720", "#55602a"]);
    }
    const rocks = of("boulder").filter((s) => s.look % 3 === v);
    if (rocks.length > 0) lay(boxMap(boulder([1, 1, 1], v * 137 + 3, 2)), surfaceMaterial("earth", "#54524e"), rocks, [1, 1, 1]);
  }
  HOUSES.forEach((real, v) => {
    const list = of("house").filter((s) => s.look % HOUSES.length === v);
    if (list.length === 0) return;
    const parts = houseParts(real, v * 71 + 13);
    const skins = houseMaterials(v, mood);
    for (const [name, g] of Object.entries(parts) as Array<[keyof Parts, THREE.BufferGeometry]>) lay(g, skins[name], list, real);
  });
  TOWERS.forEach((real, v) => {
    const near = (s: Spot) => TOWERS.reduce((best, t, i) => (Math.abs(t[1] - s.size[1]) < Math.abs(TOWERS[best][1] - s.size[1]) ? i : best), 0);
    const list = of("tower").filter((s) => near(s) === v);
    if (list.length === 0) return;
    for (let tone = 0; tone < 2; tone++) {
      const some = list.filter((s) => s.look % 2 === tone);
      if (some.length === 0) continue;
      const parts = towerParts(real, v * 37 + tone * 7 + 3);
      lay(parts.facade, facadeMaterial(v + tone * 2, isDark(mood)), some, real);
      lay(parts.trim, surfaceMaterial("plaster", v % 2 ? "#5a5753" : null), some, real);
    }
  });
  return group;
}

/** The land from the middle of the set to the horizon, in one piece. */
export function buildLand(surface: Surface, around: Around, light: WorldLight): THREE.Group {
  const group = new THREE.Group();
  const [rings, sides, far] = [170, 288, around === "none" ? 300 : 820];
  const floor = surface === "wood" || surface === "stone" || surface === "brick" || surface === "asphalt" || surface === "plaster";
  const { hills, sea, streets } = AROUND_PLAN[around];
  const flat = floor && hills === 0;
  const pos: number[] = [];
  const index: number[] = [];
  const wave = (x: number, z: number) => {
    const ridge = 1 - Math.abs(layered(x / 150 + 30, z / 150 + 30, 1, 6) * 2 - 1);
    return Math.pow(ridge, 1.6) * 0.8 + layered(x / 260 + 9, z / 260 + 9, 5, 3) * 0.45;
  };
  const height = (x: number, z: number) => {
    const d = Math.hypot(x, z);
    let y = Math.min(landRise(around, x, z, wave), sunLine(light, x, z));
    // Streets stay level, open country rolls gently.
    if (!flat && streets === "none") y += Math.min(1, Math.max(0, d - 26) / 60) * (layered(x / 34 + 50, z / 34 + 50, 1, 4) - 0.42) * (floor ? 2 : 7);
    if (sea && atSea(around, x, z)) y = Math.min(y, -Math.min(4, 0.35 + Math.max(0, -9 - z) * 0.12));
    return y;
  };
  for (let r = 0; r <= rings; r++) {
    const d = far * Math.pow(r / rings, 2.1);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
      pos.push(x, height(x, z), z);
      if (r === 0) continue;
      const [p, q] = [(r - 1) * sides + s, (r - 1) * sides + ((s + 1) % sides)];
      index.push(p, p + sides, q, q, p + sides, q + sides);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g = boxMap(g);
  // Far away the ground turns to woods, bare rock and snow, by height and steepness.
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  const mean = meanColor(surface);
  const tone = new Float32Array(p.count * 3);
  const dry = surface === "snow" || surface === "sand";
  const woods = dry ? mean : [0.055, 0.075, 0.035];
  const rock = [0.2, 0.19, 0.175];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const out = around === "none" ? 0 : Math.min(1, Math.max(0, (Math.hypot(x, z) - 60) / 70));
    const steep = Math.min(1, Math.max(0, (1 - n.getY(i) - 0.1) * 4.5 + (layered(x / 22, z / 22, 3, 3) - 0.5) * 1.2));
    const snow = hills > 80 ? Math.min(1, Math.max(0, (y - 78 + (layered(x / 18, z / 18, 8, 3) - 0.5) * 40) / 16)) * (1 - steep * 0.7) : 0;
    for (let c = 0; c < 3; c++) {
      const target = (woods[c] * (1 - steep) + rock[c] * steep) * (1 - snow) + 0.75 * snow;
      tone[i * 3 + c] = 1 + (target / Math.max(0.01, mean[c]) - 1) * out;
    }
  }
  // A fine texture repeated over whole hills shows as stripes, so far land is painted by its corners only.
  const parts: Record<"near" | "far", { pos: number[]; nor: number[]; uv: number[]; color: number[] }> = { near: { pos: [], nor: [], uv: [], color: [] }, far: { pos: [], nor: [], uv: [], color: [] } };
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    const away = around !== "none" && Math.hypot(p.getX(i), p.getZ(i)) > 62;
    const to = away ? parts.far : parts.near;
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
      to.pos.push(x, y, z);
      to.nor.push(n.getX(k), n.getY(k), n.getZ(k));
      to.uv.push(uv.getX(k), uv.getY(k));
      const speck = away ? 0.6 + layered(x / 7, z / 7, 12, 4) * 0.8 : 1;
      for (let c = 0; c < 3; c++) to.color.push(tone[k * 3 + c] * (away ? mean[c] * speck : 1));
    }
  }
  for (const [name, part] of Object.entries(parts)) {
    if (part.pos.length === 0) continue;
    const piece = new THREE.BufferGeometry();
    piece.setAttribute("position", new THREE.Float32BufferAttribute(part.pos, 3));
    piece.setAttribute("normal", new THREE.Float32BufferAttribute(part.nor, 3));
    piece.setAttribute("uv", new THREE.Float32BufferAttribute(part.uv, 2));
    piece.setAttribute("color", new THREE.Float32BufferAttribute(part.color, 3));
    const land = new THREE.Mesh(piece, name === "near" ? surfaceMaterial(surface, null, { vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    land.receiveShadow = name === "near";
    group.add(land);
  }
  if (sea) {
    const w = new THREE.PlaneGeometry(1700, 900, 1, 1);
    w.rotateX(-Math.PI / 2);
    w.translate(0, -0.12, -440);
    const water = new THREE.Mesh(boxMap(w), surfaceMaterial("sand", null, { map: null, roughnessMap: null, color: "#0d1f27", roughness: 0.1, normalScale: new THREE.Vector2(0.45, 0.45) }));
    water.receiveShadow = true;
    group.add(water);
  }
  return group;
}
