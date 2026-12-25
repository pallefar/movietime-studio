import { defaultCamera } from "./camera";
import { guessAround } from "./around";
import type { Around, Kind, Surface, V3, World, WorldItem, WorldLight } from "./types";

const NAMES: Record<Kind, string> = { figure: "Person", box: "Block", wall: "Wall", column: "Column", arch: "Arch", stairs: "Stairs", house: "House", rock: "Rock", tree: "Tree", hills: "Hills", water: "Water", fire: "Fire", model: "3D model" };
const SIZES: Record<Kind, V3> = { figure: [0.6, 1.8, 0.4], box: [1, 1, 1], wall: [6, 3, 0.3], column: [0.8, 5, 0.8], arch: [4, 5, 1], stairs: [3, 1.6, 3], house: [10, 7, 8], rock: [1.6, 1.1, 1.4], tree: [5, 8, 5], hills: [160, 28, 50], water: [60, 0.02, 60], fire: [1, 1.6, 1], model: [1, 1.8, 1] };
const SURFACE: Record<Kind, Surface> = { figure: "cloth", box: "wood", wall: "plaster", column: "stone", arch: "stone", stairs: "stone", house: "plaster", rock: "stone", tree: "wood", hills: "earth", water: "stone", fire: "stone", model: "clay" };

export const kindName = (kind: Kind) => NAMES[kind];

export function newItem(kind: Kind, items: WorldItem[], over: Partial<WorldItem> = {}): WorldItem {
  let n = items.filter((i) => i.kind === kind).length + 1;
  while (items.some((i) => i.id === `${kind}-${n}`)) n++;
  return { id: `${kind}-${n}`, kind, name: `${NAMES[kind]} ${n}`, at: [0, 0, 0], size: [...SIZES[kind]] as V3, yaw: 0, surface: SURFACE[kind], color: null, ...(kind === "figure" ? { outfit: "plain" as const } : {}), ...over };
}

export const SETS = {
  plain: "Open ground",
  bridge: "Stone bridge",
  hall: "Great hall",
  forest: "Forest",
  street: "Old street",
  room: "Room",
  shore: "Shore",
} as const;
export type SetId = keyof typeof SETS;

const WORDS: Array<[SetId, RegExp]> = [
  ["bridge", /\bbridge|causeway/],
  ["hall", /\bhall|throne|cathedral|temple|cave|cavern|palace/],
  ["forest", /\bforest|wood(s|land)\b|trees?\b|jungle/],
  ["street", /\bstreet|alley|city|town|village|market/],
  ["shore", /\bsea|shore|beach|coast|harbou?r|lake|river/],
  ["room", /\broom|kitchen|office|bedroom|cabin|tavern|house|indoors?/],
];

export function guessSet(text: string): SetId {
  return WORDS.find(([, words]) => words.test(text.toLowerCase()))?.[0] ?? "plain";
}

export function guessLight(text: string): WorldLight {
  const t = text.toLowerCase();
  const mood = /\bnight|moon|midnight|starlight/.test(t) ? "night" : /dusk|twilight|evening/.test(t) ? "dusk" : /sunset|sunrise|golden|dawn/.test(t) ? "golden" : /rain|storm|overcast|grey sky|gray sky|fog|mist|snow/.test(t) ? "overcast" : "day";
  return { mood, azimuth: 215, haze: /fog|mist|haze|smoke/.test(t) ? 0.6 : 0.2, exposure: 1 };
}

/** A first set to change, picked from the words of the film. */
export function starterWorld(set: SetId, text: string, title: string): World {
  const items: WorldItem[] = [];
  const put = (kind: Kind, over: Partial<WorldItem>) => void items.push(newItem(kind, items, over));
  const t = text.toLowerCase();
  const cloak = /cloak|cape|warrior|knight|king|queen|wizard/.test(t);
  const people = /\btwo\b|\bboth\b|each other|face to face|\bcouple\b/.test(t) ? 2 : 1;
  let ground: Surface = "earth";
  const around: Around = { bridge: "mountains", hall: "mountains", forest: "forest", street: "town", room: "none", shore: "sea", plain: guessAround(t) }[set] as Around;
  if (set === "bridge") {
    ground = "earth";
    put("water", { name: "River", at: [0, 0.05, 0], size: [170, 0.02, 40] });
    put("box", { name: "Bridge deck", at: [0, 1.8, 0], size: [6, 0.7, 44], surface: "stone" });
    for (const z of [-18, -6, 6, 18]) put("box", { name: `Pier ${items.length - 1}`, at: [0, 0, z], size: [5, 1.8, 2.4], surface: "stone" });
    for (const x of [-2.8, 2.8]) put("wall", { name: x < 0 ? "Left parapet" : "Right parapet", at: [x, 2.5, 0], size: [0.4, 0.9, 44], surface: "stone" });
    put("arch", { name: "Gate", at: [0, 2.5, -21], size: [7, 8, 2] });
    for (const z of [-25, 25]) put("stairs", { name: z < 0 ? "Far steps" : "Near steps", at: [0, 0, z], size: [6, 2.5, 6], yaw: z < 0 ? 180 : 0 });
    for (let i = 0; i < 10; i++) put("rock", { name: `Bank rock ${i + 1}`, at: [(i % 2 ? 1 : -1) * (4.6 + (i % 5) * 2.7), -0.3, (i < 5 ? -1 : 1) * (19.5 + (i % 3) * 1.4)], size: [2 + (i % 3), 1.1 + (i % 4) * 0.4, 2.2], yaw: i * 63 });
  } else if (set === "hall") {
    ground = "stone";
    for (const x of [-5, 5]) for (const z of [-16, -10, -4, 2, 8]) put("column", { at: [x, 0, z], size: [1.1, 9, 1.1] });
    put("wall", { name: "Back wall", at: [0, 0, -20], size: [22, 11, 0.6], surface: "stone" });
    put("wall", { name: "Left wall", at: [-10, 0, -4], size: [0.6, 11, 32], surface: "stone" });
    put("stairs", { name: "Dais", at: [0, 0, -14], size: [7, 1, 3], yaw: 180 });
    for (const x of [-3.6, 3.6]) put("fire", { at: [x, 0, -11], size: [0.8, 1.4, 0.8] });
  } else if (set === "forest") {
    ground = "grass";
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const r = 6 + i * 1.25;
      put("tree", { at: [Math.sin(a) * r, 0, Math.cos(a) * r - 4], size: [4 + (i % 3), 8 + ((i * 7) % 5), 4 + (i % 3)], yaw: i * 47 });
    }
    for (let i = 0; i < 5; i++) put("rock", { at: [Math.sin(i * 1.9 + 1) * 4.6, -0.15, Math.cos(i * 1.9 + 1) * 4.6], yaw: i * 70 });
  } else if (set === "street") {
    ground = "stone";
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) put("house", { at: [side * (7.6 + (i % 2) * 0.5), 0, 10 - i * 8.4], size: [8.2, 7 + ((i * 3 + side + 1) % 4), 7.4], yaw: side * -90, surface: i % 2 ? "brick" : "plaster" });
    put("arch", { name: "Town gate", at: [0, 0, -34], size: [8, 8, 2] });
  } else if (set === "room") {
    ground = "wood";
    put("wall", { name: "Back wall", at: [0, 0, -3], size: [7, 3, 0.2] });
    put("wall", { name: "Side wall", at: [-3.5, 0, 0], size: [0.2, 3, 6] });
    put("box", { name: "Table", at: [0.9, 0, -1.2], size: [1.6, 0.75, 0.8] });
    put("box", { name: "Shelf", at: [-2.4, 0, -2.7], size: [1.4, 2.1, 0.4] });
  } else if (set === "shore") {
    ground = "sand";
    for (let i = 0; i < 7; i++) put("rock", { at: [-9 + i * 3.1, -0.2, -7 - (i % 3) * 1.7], size: [1.8 + (i % 3), 1.2 + (i % 2), 1.6], yaw: i * 55 });
  } else {
    ground = around === "city" ? "asphalt" : around === "town" ? "stone" : /snow|ice|winter/.test(t) ? "snow" : /desert|sand/.test(t) ? "sand" : "grass";
    if (around !== "city" && around !== "town") for (let i = 0; i < 6; i++) put("rock", { at: [-8 + i * 3.6, -0.2, -6 - (i % 3) * 3], yaw: i * 61, size: [1.4 + (i % 3) * 0.6, 0.9 + (i % 2) * 0.5, 1.3] });
  }
  const floor = set === "bridge" ? 2.5 : 0;
  for (let i = 0; i < people; i++) put("figure", { at: [people > 1 ? (i ? 0.9 : -0.9) : 0, floor, 0], yaw: people > 1 ? (i ? -90 : 90) : set === "bridge" || set === "shore" ? 180 : 0, outfit: cloak ? "cloak" : "plain" });
  return { version: 1, name: title, ground, around, light: guessLight(text), items, shots: {} };
}

/** Lets the first person walk or run in the shots whose words say so. */
export function blockFilm(world: World, shots: Array<{ n: number; seconds: number; action: string }>): World {
  const who = world.items.find((i) => i.kind === "figure");
  if (!who) return world;
  const staged = { ...world.shots };
  for (const shot of shots) {
    const text = shot.action.toLowerCase();
    const run = /\b(run|sprint|charge|flee|race)(s|es|ning|ing)?\b/.test(text);
    if (!run && !/\b(walk|stride|march|step)(s|es|ing)?\b/.test(text)) continue;
    const far = shot.seconds * (run ? 3.6 : 1.3);
    const a = (who.yaw * Math.PI) / 180;
    const to: V3 = [who.at[0] + Math.sin(a) * far, who.at[1], who.at[2] + Math.cos(a) * far];
    const old = staged[shot.n];
    staged[shot.n] = { camera: old?.camera ?? defaultCamera(), cast: { ...old?.cast, [who.id]: { from: who.at, to, yaw: who.yaw, action: run ? "run" : "walk" } } };
  }
  return { ...world, shots: staged };
}
