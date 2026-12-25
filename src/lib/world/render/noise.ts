/** Small repeatable noise, so a set looks the same every time it is opened. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seedOf = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 to 1. With a period the noise repeats without a seam. */
export function noise(x: number, y: number, z = 0, period = 0): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [fade(x - ix), fade(y - iy), fade(z - iz)];
  const wrap = (i: number) => (period ? ((i % period) + period) % period : i);
  const at = (a: number, b: number, c: number) => hash(wrap(ix + a), wrap(iy + b), iz + c);
  const low = lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v);
  if (w === 0) return low;
  return lerp(low, lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

export function layered(x: number, y: number, z = 0, octaves = 5, period = 0): number {
  let sum = 0;
  let total = 0;
  for (let o = 0, size = 0.5, f = 1; o < octaves; o++, size *= 0.5, f *= 2) {
    sum += size * noise(x * f, y * f, z * f + o * 17, period * f);
    total += size;
  }
  return sum / total;
}
