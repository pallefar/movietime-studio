import * as THREE from "three/webgpu";
import { SUN_HEIGHT } from "../around";
import type { SkyMood, V3, WorldLight } from "../types";
import { layered } from "./noise";

interface Mood {
  /** Height of the sun or moon in degrees. */
  sun: string;
  power: number;
  top: string;
  low: string;
  /** Colour of the sky around the sun, near the horizon. */
  glow: string;
  sky: number;
  clouds: number;
  cloud: string;
  exposure: number;
}

const MOODS: Record<SkyMood, Mood> = {
  day: { sun: "#fff1dc", power: 5.2, top: "#2a5ca6", low: "#a9c5de", glow: "#e8e6da", sky: 1, clouds: 0.5, cloud: "#ffffff", exposure: 0.62 },
  golden: { sun: "#ffb469", power: 5.4, top: "#46699b", low: "#dfb48a", glow: "#ffab52", sky: 0.72, clouds: 0.55, cloud: "#ffcf9e", exposure: 1.05 },
  dusk: { sun: "#ff8a58", power: 0.9, top: "#1b2a4a", low: "#6d6f8e", glow: "#e07a4e", sky: 0.34, clouds: 0.6, cloud: "#8c6f80", exposure: 2.5 },
  night: { sun: "#a9c0ea", power: 0.62, top: "#070c1a", low: "#1a2740", glow: "#2b3b58", sky: 0.16, clouds: 0.45, cloud: "#26324a", exposure: 4.6 },
  overcast: { sun: "#f2f3f2", power: 1.5, top: "#75838f", low: "#b9c1c6", glow: "#d6d8d6", sky: 0.95, clouds: 0.95, cloud: "#8f979e", exposure: 0.98 },
};

export function sunDirection(light: WorldLight): V3 {
  const h = (SUN_HEIGHT[light.mood] * Math.PI) / 180;
  const a = (light.azimuth * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)];
}

export interface Sky {
  texture: THREE.DataTexture;
  sun: { color: THREE.Color; power: number; direction: V3 };
  haze: THREE.Color;
  exposure: number;
}

/**
 * One picture of the whole sky. It lights the set and is the background, in the live view and in the
 * path-traced still, so both show the same light.
 */
export function makeSky(light: WorldLight): Sky {
  const m = MOODS[light.mood];
  const [w, h] = [1024, 512];
  const data = new Float32Array(w * h * 4);
  const c = (hex: string) => new THREE.Color(hex);
  const [top, low, glow, cloud] = [c(m.top), c(m.low), c(m.glow), c(m.cloud)];
  const sun = sunDirection(light);
  const ground = low.clone().multiplyScalar(0.28);
  const out = new THREE.Color();
  for (let y = 0; y < h; y++) {
    // Row 0 is the bottom of the picture.
    const v = (0.5 - (y + 0.5) / h) * Math.PI;
    const dy = -Math.sin(v);
    const flat = Math.cos(v);
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w - 0.5) * Math.PI * 2;
      const [dx, dz] = [Math.cos(u) * flat, Math.sin(u) * flat];
      const near = Math.max(0, dx * sun[0] + dy * sun[1] + dz * sun[2]);
      if (dy < 0) out.copy(low).lerp(ground, Math.min(1, -dy * 6));
      else {
        out.copy(low).lerp(top, Math.pow(dy, 0.48));
        out.lerp(glow, Math.min(1, Math.pow(near, 5) * 0.75 * Math.pow(1 - dy, 2.5) + Math.pow(near, 60) * 0.5));
        if (dy > 0.015) {
          const [cx, cz] = [dx / (dy + 0.12), dz / (dy + 0.12)];
          const d = layered(cx * 1.1 + 40, cz * 1.1 + 40, 2.5, 6);
          const cover = Math.min(1, Math.max(0, (d - (0.74 - m.clouds * 0.42)) * 4.5)) * Math.min(1, dy * 9);
          const lit = 0.72 + 0.5 * Math.min(1, Math.max(0, layered(cx * 1.1 + 40 + sun[0] * 0.25, cz * 1.1 + 40 + sun[2] * 0.25, 2.5, 4) < d ? 0.8 : 0.25)) + Math.pow(near, 8) * 0.6;
          out.lerp(cloud.clone().multiplyScalar(lit), cover * 0.85);
        }
      }
      const i = (y * w + x) * 4;
      data[i] = out.r * m.sky;
      data[i + 1] = out.g * m.sky;
      data[i + 2] = out.b * m.sky;
      data[i + 3] = 1;
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return { texture, sun: { color: c(m.sun), power: m.power, direction: sun }, haze: low.clone().lerp(glow, 0.25).multiplyScalar(m.sky), exposure: m.exposure * light.exposure };
}
