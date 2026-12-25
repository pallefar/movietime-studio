import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { actAt, holderOf } from "../camera";
import type { Action, ShotStaging, SkyMood, V3, World, WorldItem } from "../types";
import { houseMaterials, houseParts } from "./around";
import { layered, random, seedOf } from "./noise";
import { LITTER, leafMaterial, surfaceMaterial } from "./materials";
import type { Surface } from "../types";

/** Lays textures over a shape in metres, from the side each face looks to, so nothing is stretched. */
export function boxMap(source: THREE.BufferGeometry, offset = 0): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source;
  const smooth = g.getAttribute("normal") as THREE.BufferAttribute;
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  const [a, b, c, e, f] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const nrm = e.subVectors(b, a).cross(f.subVectors(c, a));
    const [nx, ny, nz] = [Math.abs(nrm.x), Math.abs(nrm.y), Math.abs(nrm.z)];
    for (const [j, q] of [a, b, c].entries()) {
      const at = (i + j) * 2;
      if (ny >= nx && ny >= nz) [uv[at], uv[at + 1]] = [q.x + offset, q.z + offset];
      else if (nx >= nz) [uv[at], uv[at + 1]] = [q.z + offset, q.y];
      else [uv[at], uv[at + 1]] = [q.x + offset, q.y];
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (!smooth) g.computeVertexNormals();
  return g;
}

/** Every built item can be set to a moment of the shot. */
export interface Built {
  object: THREE.Object3D;
  pose: (act: Pose) => void;
  /** Where a held thing goes. */
  hand?: (big: boolean, into: THREE.Vector3) => THREE.Vector3;
}

export interface Pose {
  action: Action;
  rest: Action;
  /** How much of "action" shows against "rest", 0 to 1. */
  blend: number;
  walked: number;
  seconds: number;
  head: [number, number];
  /** Holds something in one hand, or in both when it is big. */
  holds: "none" | "one" | "both";
}

const still = (object: THREE.Object3D): Built => ({ object, pose: () => {} });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A box with worn edges. */
export function block(w: number, h: number, d: number, wear: number): THREE.BufferGeometry {
  const r = Math.min(wear, w * 0.2, h * 0.2, d * 0.2);
  const shape = new THREE.Shape();
  const [x, z] = [w / 2 - r, d / 2 - r];
  shape.moveTo(-x, -z).lineTo(x, -z).lineTo(x, z).lineTo(-x, z).closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - r * 2), bevelEnabled: r > 0.0005, bevelThickness: r, bevelSize: r, bevelSegments: 2, steps: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, r, 0);
  return g;
}

export function boulder(size: V3, seed: number, detail = 5): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail * 4);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const s = seed % 997;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // Cut flat faces first, then roughen them.
    let r = 1;
    for (let k = 0; k < 9; k++) {
      const a = k * 2.399 + s;
      const y = 1 - (k / 8) * 2;
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      const d = v.x * Math.cos(a) * q + v.y * y + v.z * Math.sin(a) * q;
      if (d > 0) r = Math.min(r, (0.68 + ((k * 37 + s) % 10) * 0.022) / d);
    }
    r += (layered(v.x * 2 + s, v.y * 2, v.z * 2, 5) - 0.5) * 0.28;
    v.multiplyScalar(r * 0.56);
    p.setXYZ(i, v.x * size[0], (v.y + 0.5) * size[1], v.z * size[2]);
  }
  g.computeVertexNormals();
  return g;
}

function hills(size: V3, seed: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size[0], size[2], 180, 70);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const s = (seed % 101) * 1.7;
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) / size[0], p.getZ(i) / size[2]];
    const edge = Math.max(0, 1 - Math.pow(Math.abs(u) * 2, 4)) * Math.max(0, 1 - Math.pow(Math.abs(v) * 2, 2));
    const ridge = 1 - Math.abs(layered(u * 7 + s, v * 3, 1, 6) * 2 - 1);
    p.setY(i, size[1] * edge * (ridge * 0.75 + layered(u * 22 + s, v * 9, 4, 4) * 0.25) - 0.4);
  }
  g.computeVertexNormals();
  return g;
}

function arch(size: V3): THREE.BufferGeometry {
  const [w, h, d] = size;
  const open = w * 0.32;
  const spring = Math.max(0.2, h * 0.86 - open);
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0).lineTo(-w / 2, h).lineTo(w / 2, h).lineTo(w / 2, 0).lineTo(open, 0).lineTo(open, spring);
  shape.absarc(0, spring, open, 0, Math.PI, false);
  shape.lineTo(-open, 0).closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 28 });
  g.translate(0, 0, -(d - 0.1) / 2);
  return g;
}

function column(size: V3): THREE.BufferGeometry {
  const [w, h] = size;
  const r = w / 2;
  const profile: Array<[number, number]> = [[r, 0], [r, 0.18], [r * 0.93, 0.24], [r * 0.8, 0.32], [r * 0.76, h * 0.35], [r * 0.7, h - 0.5], [r * 0.78, h - 0.42], [r * 0.95, h - 0.24], [r, h - 0.2], [r, h]];
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 40);
}

function stairs(size: V3): THREE.BufferGeometry {
  const steps = Math.max(1, Math.round(size[1] / 0.18));
  return mergeGeometries(
    Array.from({ length: steps }, (_, i) => {
      const depth = (size[2] / steps) * (steps - i);
      const g = block(size[0], size[1] / steps, depth, 0.02);
      g.translate(0, (size[1] / steps) * i, -(size[2] - depth) / 2);
      return g;
    })
  );
}

/** The wood and the leaves of a tree. */
export function treeShape(seed: number, w: number, h: number, perTuft: number, leaf: number): { wood: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const rnd = random(seed);
  const wood: THREE.BufferGeometry[] = [];
  const leaves: number[] = [];
  const normals: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) => {
    const d = new THREE.Vector3().subVectors(to, from);
    const g = new THREE.CylinderGeometry(r1, r0, d.length(), 9, 3);
    g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    g.translate(from.x, from.y, from.z);
    wood.push(g);
  };
  const tuft = (at: THREE.Vector3, size: number) => {
    for (let i = 0; i < perTuft; i++) {
      const o = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.75, rnd() - 0.5).multiplyScalar(size * 2);
      const c = o.clone().add(at);
      const a = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      const b = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(a).normalize();
      const l = (0.09 + rnd() * 0.09) * leaf;
      const q = [a.clone().multiplyScalar(-l), b.clone().multiplyScalar(l * 0.5), a.clone().multiplyScalar(l), b.clone().multiplyScalar(-l * 0.5)].map((x) => x.add(c));
      // Leaves take the light of the whole crown, which looks fuller than their own flat side.
      const nrm = o.normalize().lerp(up, 0.35).normalize();
      for (const k of [0, 1, 2, 0, 2, 3]) {
        leaves.push(q[k].x, q[k].y, q[k].z);
        normals.push(nrm.x, nrm.y, nrm.z);
      }
    }
  };
  const thick = Math.max(0.08, h * 0.019);
  const fork = new THREE.Vector3((rnd() - 0.5) * 0.4, h * 0.42, (rnd() - 0.5) * 0.4);
  limb(new THREE.Vector3(0, -0.2, 0), fork, thick * 1.35, thick * 0.8);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + rnd();
    const lift = 0.5 + rnd() * 0.42;
    const from = fork.clone().multiplyScalar(0.7 + rnd() * 0.3);
    const to = new THREE.Vector3(Math.cos(a) * w * 0.36 * (0.5 + rnd() * 0.5), h * lift, Math.sin(a) * w * 0.36 * (0.5 + rnd() * 0.5));
    limb(from, to, thick * 0.5, thick * 0.12);
    for (let k = 0; k < 3; k++) tuft(to.clone().lerp(from, k * 0.24).add(new THREE.Vector3((rnd() - 0.5) * w * 0.2, rnd() * h * 0.07, (rnd() - 0.5) * w * 0.2)), w * 0.115 + rnd() * 0.12);
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute("position", new THREE.Float32BufferAttribute(leaves, 3));
  crown.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  crown.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((leaves.length / 3) * 2), 2));
  return { wood: boxMap(mergeGeometries(wood)), crown };
}

function tree(item: WorldItem): Built {
  const { wood, crown } = treeShape(seedOf(item.id), item.size[0], item.size[1], 130, 1);
  const group = new THREE.Group();
  group.add(mesh(wood, surfaceMaterial("earth", "#3d352c")));
  group.add(mesh(crown, leafMaterial(item.color ?? "#48592a")));
  return still(group);
}

function fire(item: WorldItem): Built {
  const group = new THREE.Group();
  const [w, h] = item.size;
  const rnd = random(seedOf(item.id));
  const flames: Array<{ m: THREE.Mesh; phase: number; tall: number }> = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.ConeGeometry(w * (0.1 + rnd() * 0.12), 1, 10, 8);
    g.translate(0, 0.5, 0);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      const bulge = 1 + Math.sin(Math.min(1, y) * Math.PI) * 0.7;
      const bend = (layered(y * 3, i * 9.1, 2, 3) - 0.5) * 0.55 * y;
      p.setX(k, p.getX(k) * bulge + bend * w);
      p.setZ(k, p.getZ(k) * bulge - bend * w * 0.6);
    }
    g.computeVertexNormals();
    const hot = i < 4;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x000000, emissive: hot ? "#ffb347" : "#ff5a14", emissiveIntensity: hot ? 9 : 5, transparent: true, opacity: 0.86 }));
    m.position.set((rnd() - 0.5) * w * 0.6, 0.05, (rnd() - 0.5) * w * 0.6);
    group.add(m);
    flames.push({ m, phase: rnd() * 9, tall: h * (hot ? 0.45 + rnd() * 0.25 : 0.65 + rnd() * 0.35) });
  }
  const logs = Array.from({ length: 4 }, (_, i) => {
    const g = new THREE.CylinderGeometry(w * 0.07, w * 0.08, w * 0.95, 8);
    g.rotateZ(Math.PI / 2 - 0.12);
    g.rotateY(i * 0.8);
    g.translate(0, 0.07, 0);
    return g;
  });
  group.add(mesh(boxMap(mergeGeometries(logs)), surfaceMaterial("wood", "#241a14")));
  const lamp = new THREE.PointLight("#ff8a3c", 1, 0, 2);
  lamp.position.y = h * 0.65;
  lamp.castShadow = false;
  group.add(lamp);
  return {
    object: group,
    pose: ({ seconds: s }) => {
      const flicker = 0.85 + 0.15 * Math.sin(s * 11.3) * Math.sin(s * 7.1 + 1) + 0.08 * Math.sin(s * 23);
      lamp.intensity = 42 * h * w * flicker;
      for (const f of flames) f.m.scale.set(1, f.tall * (0.82 + 0.22 * Math.sin(s * 9 + f.phase) + 0.1 * Math.sin(s * 17 + f.phase * 2)), 1);
    },
  };
}

/** A person made of simple round parts: enough for size, pose, walk and where they look. */
function figure(item: WorldItem): Built {
  const h = item.size[1];
  const k = h / 1.8;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.scale.setScalar(k);
  const cloth = surfaceMaterial("cloth", item.color ?? "#3c3f47");
  const dark = surfaceMaterial("cloth", "#26231f");
  const skin = new THREE.MeshStandardMaterial({ color: "#b98a6c", roughness: 0.55 });
  const hair = new THREE.MeshStandardMaterial({ color: "#1d1612", roughness: 0.75 });
  const turned = (points: Array<[number, number]>, material: THREE.Material, flat = 1) => {
    const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 22);
    g.scale(1, 1, flat);
    return mesh(boxMap(g), material);
  };
  const joint = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const j = new THREE.Group();
    j.position.set(x, y, z);
    parent.add(j);
    return j;
  };
  const limb = (parent: THREE.Object3D, len: number, r0: number, r1: number, material: THREE.Material) =>
    parent.add(turned([[0, -len - r1 * 0.6], [r1 * 0.8, -len - r1 * 0.25], [r1, -len + 0.03], [r0 * 1.04, -len * 0.35], [r0, -0.02], [r0 * 0.75, r0 * 0.6], [0, r0 * 0.85]], material));

  const hips = joint(body, 0, 0.93);
  const chest = joint(hips, 0, 0.06);
  chest.add(turned([[0, -0.12], [0.15, -0.1], [0.165, 0], [0.142, 0.14], [0.168, 0.32], [0.176, 0.4], [0.13, 0.475], [0.062, 0.51], [0.055, 0.56], [0, 0.57]], cloth, 0.66));
  const head = joint(chest, 0, 0.62);
  const skull = mesh(new THREE.SphereGeometry(0.1, 28, 20), skin);
  skull.scale.set(0.78, 1.16, 0.95);
  skull.position.y = 0.075;
  const nose = mesh(new THREE.ConeGeometry(0.014, 0.036, 8), skin);
  nose.rotation.x = Math.PI / 2 + 0.3;
  nose.position.set(0, 0.066, 0.099);
  const cap = mesh(new THREE.SphereGeometry(0.106, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
  cap.scale.set(0.8, 1.15, 0.99);
  cap.position.set(0, 0.083, -0.014);
  cap.rotation.x = -0.42;
  head.add(skull, nose, cap);

  const legs = [-1, 1].map((side) => {
    const hip = joint(hips, side * 0.088, -0.03);
    limb(hip, 0.42, 0.083, 0.055, dark);
    const knee = joint(hip, 0, -0.43);
    limb(knee, 0.41, 0.055, 0.037, dark);
    const ankle = joint(knee, 0, -0.42);
    const foot = mesh(new THREE.CapsuleGeometry(0.042, 0.16, 6, 14), hair);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1, 1, 0.85);
    foot.position.set(0, -0.012, 0.055);
    ankle.add(foot);
    return { hip, knee, ankle };
  });
  const arms = [-1, 1].map((side) => {
    const shoulder = joint(chest, side * 0.188, 0.42);
    limb(shoulder, 0.28, 0.05, 0.038, cloth);
    const elbow = joint(shoulder, 0, -0.29);
    limb(elbow, 0.24, 0.037, 0.026, cloth);
    const hand = mesh(new THREE.SphereGeometry(0.042, 14, 10), skin);
    hand.scale.set(0.55, 1.35, 0.85);
    hand.position.y = -0.3;
    elbow.add(hand);
    return { shoulder, elbow, side };
  });
  let drape: THREE.Group | null = null;
  if (item.outfit === "cloak" || item.outfit === "robe") {
    const robe = item.outfit === "robe";
    drape = joint(chest, 0, 0.47);
    const g = new THREE.CylinderGeometry(0.13, robe ? 0.3 : 0.36, robe ? 1.36 : 1.32, 64, 24, true, robe ? 0 : Math.PI * 0.42, robe ? Math.PI * 2 : Math.PI * 1.16);
    g.translate(0, robe ? -0.71 : -0.66, 0);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const down = -y / 1.35;
      const a = Math.atan2(z, x);
      const fold = 1 + Math.sin(a * 13 + layered(a * 2, down * 2, 1, 2) * 3) * 0.07 * down;
      const shoulder = 1 + Math.max(0, 1 - Math.abs(down - 0.06) * 9) * 0.62;
      p.setXYZ(i, x * fold * shoulder, y, z * fold * 0.82);
    }
    g.computeVertexNormals();
    const cover = surfaceMaterial("cloth", item.color ?? (robe ? "#5a4a38" : "#1c1b1f"), { side: THREE.DoubleSide });
    drape.add(mesh(boxMap(g), cover));
  }
  const joints = [hips, chest, head, ...legs.flatMap((l) => [l.hip, l.knee, l.ankle]), ...arms.flatMap((a) => [a.shoulder, a.elbow])];
  const stance = (action: Action, walked: number, s: number) => {
      const going = action === "walk" || action === "run";
      const run = action === "run";
      const stride = (run ? 2.3 : 1.42) * k;
      const phase = going ? (walked / stride) * Math.PI * 2 : 0;
      const swing = going ? (run ? 0.86 : 0.46) : 0;
      const breath = Math.sin(s * 1.7) * 0.008;
      legs.forEach((leg, i) => {
        const a = phase + i * Math.PI;
        const forward = Math.sin(a);
        const lift = Math.max(0, Math.cos(a));
        leg.hip.rotation.x = -forward * swing - (run ? 0.18 : 0.02) * lift;
        leg.knee.rotation.x = going ? (run ? 0.35 : 0.1) + lift * (run ? 1.35 : 0.75) : 0.03;
        leg.ankle.rotation.x = -(leg.hip.rotation.x + leg.knee.rotation.x) * (going ? 0.55 : 1);
        leg.hip.rotation.z = (i ? 1 : -1) * 0.03;
      });
      arms.forEach((arm, i) => {
        const forward = Math.sin(phase + (i ? 0 : Math.PI));
        arm.shoulder.rotation.x = -forward * swing * 0.85 + 0.04;
        arm.elbow.rotation.x = run ? -1.45 : going ? -0.32 - Math.max(0, forward) * 0.25 : -0.16;
        arm.shoulder.rotation.z = arm.side * 0.11;
      });
      chest.rotation.set(run ? 0.2 : going ? 0.045 : breath, Math.sin(phase) * swing * 0.16, 0);
      head.rotation.x = run ? -0.14 : 0;
      hips.position.y = 0.93 + (going ? -Math.abs(Math.sin(phase)) * (run ? 0.075 : 0.042) + (run ? 0.05 * Math.abs(Math.cos(phase)) : 0) : 0);
      if (drape) drape.rotation.x = (run ? 0.42 : going ? 0.12 : 0) + Math.sin(s * 2.1) * 0.018 + Math.sin(phase * 2) * swing * 0.05;
      if (action === "sit") {
        hips.position.y = 0.5;
        for (const leg of legs) {
          leg.hip.rotation.x = -1.5;
          leg.knee.rotation.x = 1.5;
          leg.ankle.rotation.x = 0;
        }
        for (const arm of arms) {
          arm.shoulder.rotation.x = -0.55;
          arm.elbow.rotation.x = -0.8;
        }
      }
      if (action === "raise") {
        arms[0].shoulder.rotation.x = -2.5 + breath;
        arms[0].elbow.rotation.x = -0.35;
      }
      if (action === "kneel") {
        hips.position.y = 0.5;
        legs[0].hip.rotation.x = -1.5;
        legs[0].knee.rotation.x = 1.55;
        legs[0].ankle.rotation.x = 0;
        legs[1].hip.rotation.x = 0.08;
        legs[1].knee.rotation.x = 1.5;
        legs[1].ankle.rotation.x = 0.9;
        chest.rotation.x = 0.14;
      }
      if (action === "talk") {
        // Hands and head move with the words, never quite the same way twice.
        const beat = Math.sin(s * 3.1) * 0.5 + Math.sin(s * 5.3 + 1.2) * 0.3 + Math.sin(s * 8.7 + 0.4) * 0.2;
        const other = Math.sin(s * 2.3 + 2) * 0.6 + Math.sin(s * 4.9) * 0.4;
        arms[1].shoulder.rotation.x = -0.5 - beat * 0.18;
        arms[1].elbow.rotation.x = -1.15 - beat * 0.3;
        arms[1].shoulder.rotation.z = 0.2 + other * 0.08;
        arms[0].shoulder.rotation.x = -0.2 - Math.max(0, other) * 0.2;
        arms[0].elbow.rotation.x = -0.6 - Math.max(0, other) * 0.4;
        head.rotation.x = beat * 0.06;
        chest.rotation.y = other * 0.05;
      }
      if (action === "reach") {
        arms[1].shoulder.rotation.x = -1.15 + breath;
        arms[1].elbow.rotation.x = -0.35;
        chest.rotation.x = 0.07;
      }
  };
  const before = joints.map(() => new THREE.Vector3());
  const place = new THREE.Vector3();
  return {
    object: root,
    pose: ({ action, rest, blend, walked, seconds, head: look, holds }) => {
      if (blend < 1) {
        stance(rest, walked, seconds);
        joints.forEach((j, i) => before[i].set(j.rotation.x, j.rotation.y, j.rotation.z));
      }
      const [restHeight, restDrape] = [hips.position.y, drape?.rotation.x ?? 0];
      stance(action, walked, seconds);
      if (blend < 1) {
        joints.forEach((j, i) => j.rotation.set(before[i].x + (j.rotation.x - before[i].x) * blend, before[i].y + (j.rotation.y - before[i].y) * blend, before[i].z + (j.rotation.z - before[i].z) * blend));
        hips.position.y = restHeight + (hips.position.y - restHeight) * blend;
        if (drape) drape.rotation.x = restDrape + (drape.rotation.x - restDrape) * blend;
      }
      head.rotation.y = (look[0] * Math.PI) / 180 - chest.rotation.y;
      head.rotation.x -= (look[1] * Math.PI) / 180;
      if (holds !== "none" && action !== "reach")
        for (const arm of holds === "both" ? arms : arms.slice(1)) {
          arm.shoulder.rotation.x = -0.5;
          arm.shoulder.rotation.z = arm.side * 0.02;
          arm.elbow.rotation.x = -1.05;
        }
    },
    hand: (big, into) => {
      root.updateWorldMatrix(true, true);
      arms[1].elbow.localToWorld(into.set(0, -0.33, 0.03));
      return big ? into.add(arms[0].elbow.localToWorld(place.set(0, -0.33, 0.03))).multiplyScalar(0.5) : into;
    },
  };
}

/** A .glb model, scaled to the item's height. Its first animation plays if it has one. */
async function model(item: WorldItem, url: (file: string) => string): Promise<Built> {
  const holder = new THREE.Group();
  if (!item.file) return still(holder);
  const gltf = await new GLTFLoader().loadAsync(url(item.file));
  const inner = gltf.scene;
  inner.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const k = item.size[1] / Math.max(1e-3, size.y);
  inner.scale.multiplyScalar(k);
  const middle = box.getCenter(new THREE.Vector3());
  inner.position.add(new THREE.Vector3(-middle.x * k, -box.min.y * k, -middle.z * k));
  holder.add(inner);
  const clip = gltf.animations[0];
  if (!clip) return still(holder);
  const mixer = new THREE.AnimationMixer(inner);
  mixer.clipAction(clip).play();
  return { object: holder, pose: ({ seconds }) => mixer.setTime(seconds) };
}

export async function buildItem(item: WorldItem, url: (file: string) => string, mood: SkyMood): Promise<Built> {
  const skin = () => surfaceMaterial(item.surface, item.color);
  const seed = seedOf(item.id);
  const [w, h, d] = item.size;
  switch (item.kind) {
    case "figure":
      return figure(item);
    case "box":
    case "wall":
      return still(mesh(boxMap(block(w, h, d, item.surface === "stone" ? 0.045 : 0.012), seed % 7), skin()));
    case "column":
      return still(mesh(boxMap(column(item.size)), skin()));
    case "arch":
      return still(mesh(boxMap(arch(item.size)), skin()));
    case "stairs":
      return still(mesh(boxMap(stairs(item.size)), skin()));
    case "house": {
      const group = new THREE.Group();
      const skins = houseMaterials(seed, mood, skin());
      for (const [name, g] of Object.entries(houseParts(item.size, seed)) as Array<["wall" | "roof" | "trim" | "glass", THREE.BufferGeometry]>) group.add(mesh(g, skins[name]));
      return still(group);
    }
    case "rock":
      return still(mesh(boxMap(boulder(item.size, seed)), surfaceMaterial(item.surface === "stone" ? "earth" : item.surface, item.color ?? (item.surface === "stone" ? "#54524e" : null))));
    case "hills":
      return still(mesh(boxMap(hills(item.size, seed)), skin()));
    case "tree":
      return tree(item);
    case "fire":
      return fire(item);
    case "water": {
      const g = new THREE.PlaneGeometry(w, d, 1, 1);
      g.rotateX(-Math.PI / 2);
      const m = mesh(boxMap(g), surfaceMaterial("sand", null, { map: null, roughnessMap: null, color: item.color ?? "#0d1a1f", roughness: 0.08, normalScale: new THREE.Vector2(0.35, 0.35) }));
      m.castShadow = false;
      return still(m);
    }
    case "model":
      return model(item, url);
  }
}

/** Pebbles and grass near the middle, so the ground doesn't read as a flat sheet. */
export function buildLitter(surface: Surface, bare: WorldItem[]): THREE.Group {
  const group = new THREE.Group();
  const rnd = random(4711);
  const litter = LITTER[surface];
  const blocked = (x: number, z: number) => bare.some((b) => b.kind !== "figure" && b.kind !== "hills" && b.kind !== "tree" && Math.abs(x - b.at[0]) < b.size[0] / 2 && Math.abs(z - b.at[2]) < b.size[2] / 2);
  const spot = (reach: number): [number, number] | null => {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * reach;
    const at: [number, number] = [Math.cos(a) * r, Math.sin(a) * r];
    return blocked(...at) ? null : at;
  };
  if (litter.count > 0) {
    const shapes = Array.from({ length: 5 }, (_, i) => boulder([1, 0.7, 0.9], i * 131 + 7, 1));
    const stones: THREE.BufferGeometry[] = [];
    for (let i = 0; i < litter.count; i++) {
      const at = spot(24);
      if (!at) continue;
      const g = shapes[i % 5].clone();
      const k = litter.size * (0.35 + Math.pow(rnd(), 3) * 2.6);
      g.scale(k, k, k);
      g.rotateY(rnd() * 6.3);
      g.translate(at[0], -k * 0.2, at[1]);
      stones.push(g);
    }
    if (stones.length > 0) group.add(mesh(boxMap(mergeGeometries(stones)), surfaceMaterial("earth", "#5b5852")));
  }
  if (litter.grass) {
    // One tuft, planted many times.
    const pos: number[] = [];
    const nor: number[] = [];
    for (let i = 0; i < 46; i++) {
      const [a, r] = [rnd() * Math.PI * 2, Math.sqrt(rnd()) * 0.17];
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const tall = 0.05 + rnd() * 0.13;
      const b = rnd() * Math.PI * 2;
      const [cx, cz] = [Math.cos(b) * 0.0028, Math.sin(b) * 0.0028];
      const c = a + (rnd() - 0.5) * 2;
      const lean = tall * (0.2 + rnd() * 0.6);
      const [mx, mz] = [x + Math.cos(c) * lean * 0.35, z + Math.sin(c) * lean * 0.35];
      const [ex, ez] = [x + Math.cos(c) * lean, z + Math.sin(c) * lean];
      const [lo, hi] = [-0.01, tall * 0.6];
      pos.push(x - cx, lo, z - cz, x + cx, lo, z + cz, mx + cx, hi, mz + cz, x - cx, lo, z - cz, mx + cx, hi, mz + cz, mx - cx, hi, mz - cz, mx - cx, hi, mz - cz, mx + cx, hi, mz + cz, ex, tall, ez);
      for (let q = 0; q < 9; q++) nor.push(Math.cos(c) * 0.25, 0.95, Math.sin(c) * 0.25);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    const spots: Array<[number, number, number]> = [];
    const thick = surface === "grass" ? 11000 : 1100;
    for (let i = 0; i < thick; i++) {
      const at = spot(24);
      if (!at) continue;
      const patch = layered(at[0] / 5 + 9, at[1] / 5 + 9, 3, 3);
      if (patch > (surface === "grass" ? 0.3 : 0.55)) spots.push([...at, 0.55 + patch * 1.1]);
    }
    const lawn = new THREE.InstancedMesh(g, leafMaterial("#ffffff"), Math.max(1, spots.length));
    lawn.count = spots.length;
    const one = new THREE.Object3D();
    const tint = new THREE.Color();
    spots.forEach(([x, z, k], i) => {
      one.position.set(x, 0, z);
      one.rotation.y = rnd() * 6.3;
      one.scale.set(k, k * (0.7 + rnd() * 0.6), k);
      one.updateMatrix();
      lawn.setMatrixAt(i, one.matrix);
      lawn.setColorAt(i, tint.set(["#55602f", "#626634", "#4b5a2b", "#6e6a3c"][Math.floor(rnd() * 4)]));
    });
    lawn.receiveShadow = true;
    lawn.computeBoundingSphere();
    group.add(lawn);
  }
  return group;
}

export function placeItem(world: World, item: WorldItem, built: Built, staging: ShotStaging, t: number, seconds: number) {
  const act = actAt(world, staging, item, t, seconds);
  built.object.position.set(...act.at);
  built.object.rotation.y = (act.yaw * Math.PI) / 180;
  let holds: Pose["holds"] = "none";
  if (item.kind === "figure")
    for (const thing of world.items) {
      const held = holderOf(world, staging, thing.id, t);
      if (held && (held.share < 0.5 ? held.who : held.next) === item.id) holds = isBig(thing) ? "both" : "one";
    }
  built.pose({ ...act, seconds: t * seconds, holds });
}

const isBig = (item: WorldItem) => Math.max(item.size[0], item.size[2]) > 0.3;

/** Puts carried things in the hands that hold them. People have to be placed first. */
export function placeHeld(world: World, item: WorldItem, built: Map<string, { built: Built }>, staging: ShotStaging, t: number) {
  const held = holderOf(world, staging, item.id, t);
  const [mine, first] = [built.get(item.id)?.built.object, held && built.get(held.who)?.built];
  if (!held || !mine || !first?.hand) return;
  const at = first.hand(isBig(item), new THREE.Vector3());
  const next = held.next ? built.get(held.next)?.built : null;
  if (next?.hand && held.share > 0) at.lerp(next.hand(isBig(item), new THREE.Vector3()), held.share);
  mine.position.set(at.x, at.y - item.size[1] / 2, at.z);
  mine.rotation.y = first.object.rotation.y;
}
