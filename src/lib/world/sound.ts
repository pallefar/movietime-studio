import { landscape } from "./around";
import { cameraAt, markOf, placeAt } from "./camera";
import type { ShotStaging, Surface, V3, World } from "./types";

/** A spoken line recorded for the shot. "who" is the person in the set who says it, or null for a narrator. */
export interface SpokenLine {
  at: number;
  who: string | null;
  audio: AudioBuffer;
}

export interface Step {
  at: number;
  place: V3;
  surface: Surface;
  run: boolean;
}

/** The moments a foot lands, read from the same walk that moves the legs, so sound and picture match. */
export function footsteps(world: World, staging: ShotStaging, seconds: number): Step[] {
  const out: Step[] = [];
  for (const item of world.items) {
    if (item.kind !== "figure") continue;
    const mark = markOf(item, staging);
    const half = ((mark.action === "run" ? 2.3 : 1.42) * (item.size[1] / 1.8)) / 2;
    let last = placeAt(mark, 0).walked;
    const n = Math.ceil(seconds * 96);
    for (let i = 1; i <= n; i++) {
      const now = placeAt(mark, i / n);
      // A foot is furthest forward, and lands, a quarter of the way through each stride.
      if (Math.floor(now.walked / half - 0.5) > Math.floor(last / half - 0.5)) out.push({ at: (i / n) * seconds, place: now.at, surface: floorUnder(world, now.at), run: mark.action === "run" });
      last = now.walked;
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** What a foot lands on: the top of the box under it, or the ground. */
function floorUnder(world: World, at: V3): Surface {
  const on = world.items.find(
    (i) => (i.kind === "box" || i.kind === "stairs") && Math.abs(at[0] - i.at[0]) < i.size[0] / 2 && Math.abs(at[2] - i.at[2]) < i.size[2] / 2 && Math.abs(i.at[1] + i.size[1] - at[1]) < 0.4
  );
  return on?.surface ?? world.ground;
}

/** What each floor sounds like: the tone of the thud, how bright the scrape is and how long it lasts. */
const STEP: Record<Surface, { thud: number; bright: number; long: number; gain: number }> = {
  stone: { thud: 120, bright: 2600, long: 0.09, gain: 0.55 },
  brick: { thud: 120, bright: 2400, long: 0.09, gain: 0.5 },
  plaster: { thud: 110, bright: 2000, long: 0.08, gain: 0.45 },
  wood: { thud: 85, bright: 900, long: 0.13, gain: 0.7 },
  metal: { thud: 210, bright: 3600, long: 0.2, gain: 0.5 },
  cloth: { thud: 70, bright: 500, long: 0.09, gain: 0.25 },
  earth: { thud: 75, bright: 1100, long: 0.13, gain: 0.45 },
  grass: { thud: 65, bright: 3200, long: 0.17, gain: 0.32 },
  snow: { thud: 70, bright: 1900, long: 0.24, gain: 0.45 },
  sand: { thud: 60, bright: 1500, long: 0.2, gain: 0.32 },
  asphalt: { thud: 110, bright: 2000, long: 0.09, gain: 0.45 },
  clay: { thud: 90, bright: 1100, long: 0.1, gain: 0.4 },
};

const RATE = 48000;

/**
 * The sound of a shot, made from the set itself: steps, fire, water and the air of the place, all heard from
 * where the camera is. The same shot always gives the same sound.
 */
export async function shotSound(world: World, staging: ShotStaging, seconds: number, voices: SpokenLine[], levels: { effects: number; voices: number }): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  let seed = 20260101;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const hiss = (long: number, color: "white" | "pink" | "brown") => {
    const b = ctx.createBuffer(1, Math.ceil(long * RATE), RATE);
    const d = b.getChannelData(0);
    let [p0, p1, p2, br] = [0, 0, 0, 0];
    for (let i = 0; i < d.length; i++) {
      const w = rnd() * 2 - 1;
      if (color === "white") d[i] = w;
      else if (color === "pink") {
        p0 = 0.99765 * p0 + w * 0.099046;
        p1 = 0.963 * p1 + w * 0.2965164;
        p2 = 0.57 * p2 + w * 1.0526913;
        d[i] = (p0 + p1 + p2 + w * 0.1848) * 0.22;
      } else {
        br = (br + 0.02 * w) / 1.02;
        d[i] = br * 3.5;
      }
    }
    return b;
  };
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -10;
  out.ratio.value = 4;
  out.connect(ctx.destination);
  const effects = ctx.createGain();
  effects.gain.value = levels.effects;
  effects.connect(out);
  const speech = ctx.createGain();
  speech.gain.value = levels.voices;
  speech.connect(out);

  // The ears are at the camera and turn with it.
  const ear = ctx.listener;
  const steps = Math.max(2, Math.ceil(seconds * 12));
  for (let i = 0; i <= steps; i++) {
    const pose = cameraAt(world, staging, i / steps, seconds);
    const f = [0, 1, 2].map((k) => pose.target[k] - pose.position[k]);
    const l = Math.hypot(...f) || 1;
    const when = (i / steps) * seconds;
    const set = (param: AudioParam | undefined, v: number) => (i === 0 ? param?.setValueAtTime(v, 0) : param?.linearRampToValueAtTime(v, when));
    if (ear.positionX) {
      set(ear.positionX, pose.position[0]);
      set(ear.positionY, pose.position[1]);
      set(ear.positionZ, pose.position[2]);
      set(ear.forwardX, f[0] / l);
      set(ear.forwardY, f[1] / l);
      set(ear.forwardZ, f[2] / l);
    } else if (i === 0) {
      ear.setPosition(...pose.position);
      ear.setOrientation(f[0] / l, f[1] / l, f[2] / l, 0, 1, 0);
    }
  }
  const from = (at: V3, bus: AudioNode, near = 2.5) => {
    const p = new PannerNode(ctx, { panningModel: "equalpower", distanceModel: "inverse", refDistance: near, rolloffFactor: 1, positionX: at[0], positionY: at[1], positionZ: at[2] });
    p.connect(bus);
    return p;
  };
  const burst = (buffer: AudioBuffer, when: number, type: BiquadFilterType, hz: number, q: number, gain: number, long: number, to: AudioNode) => {
    const [src, filter, amp] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    src.buffer = buffer;
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(gain, when + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0008, when + long);
    src.connect(filter).connect(amp).connect(to);
    src.start(when, rnd() * Math.max(0, buffer.duration - long - 0.05), long + 0.05);
  };
  const white = hiss(2, "white");

  // Steps: a dull heel, then a brighter scrape.
  for (const s of footsteps(world, staging, seconds)) {
    const k = STEP[s.surface];
    const to = from(s.place, effects);
    const hard = (s.run ? 1.5 : 1) * (0.85 + rnd() * 0.3);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.frequency.setValueAtTime(k.thud * (1.4 + rnd() * 0.2), s.at);
    osc.frequency.exponentialRampToValueAtTime(k.thud * 0.55, s.at + 0.07);
    amp.gain.setValueAtTime(0, s.at);
    amp.gain.linearRampToValueAtTime(k.gain * 0.8 * hard, s.at + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0008, s.at + 0.11);
    osc.connect(amp).connect(to);
    osc.start(s.at);
    osc.stop(s.at + 0.13);
    burst(white, s.at, "bandpass", k.bright * (0.85 + rnd() * 0.3), 0.8, k.gain * 0.55 * hard, k.long, to);
    burst(white, s.at + 0.055 + rnd() * 0.02, "highpass", k.bright * 1.3, 0.5, k.gain * 0.14 * hard, k.long * 1.3, to);
  }

  /** A steady sound that swells and falls. */
  const bed = (color: "white" | "pink" | "brown", type: BiquadFilterType, hz: number, gain: number, swell: number, period: number, to: AudioNode) => {
    const [src, filter, amp] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    src.buffer = hiss(Math.min(12, seconds + 0.5), color);
    src.loop = true;
    filter.type = type;
    filter.frequency.value = hz;
    amp.gain.value = gain;
    const slow = ctx.createOscillator();
    const depth = ctx.createGain();
    slow.frequency.value = 1 / period;
    depth.gain.value = gain * swell;
    slow.connect(depth).connect(amp.gain);
    slow.start();
    src.connect(filter).connect(amp).connect(to);
    src.start();
  };

  for (const item of world.items) {
    if (item.kind === "fire") {
      const to = from([item.at[0], item.at[1] + 0.5, item.at[2]], effects, 3);
      bed("brown", "lowpass", 420, 0.5 * Math.min(2, item.size[0] * item.size[1]), 0.25, 1.7, to);
      for (let t = rnd() * 0.1; t < seconds; t += 0.03 + Math.pow(rnd(), 2) * 0.35) burst(white, t, "bandpass", 1500 + rnd() * 4200, 3, 0.12 + Math.pow(rnd(), 4) * 0.9, 0.012 + rnd() * 0.03, to);
    }
    // A river runs along its whole length, so it is heard from the nearest point of it.
    if (item.kind === "water") {
      const cam = cameraAt(world, staging, 0.5, seconds).position;
      const close = (c: number, mid: number, size: number) => Math.min(mid + size / 2, Math.max(mid - size / 2, c));
      const to = from([close(cam[0], item.at[0], item.size[0]), item.at[1], close(cam[2], item.at[2], item.size[2])], effects, 3);
      bed("pink", "bandpass", 700, 0.34, 0.3, 3.1, to);
      bed("white", "bandpass", 2300, 0.05, 0.5, 1.3, to);
    }
  }

  // The air of the place.
  const around = world.around ?? "none";
  const indoors = world.items.filter((i) => i.kind === "wall").length >= 2 && around === "none";
  const { mood } = world.light;
  const wind = indoors ? 0.05 : { day: 0.1, golden: 0.09, dusk: 0.1, night: 0.09, overcast: 0.2 }[mood];
  bed("pink", "lowpass", indoors ? 180 : 520, wind, 0.45, 5.3, effects);
  if (!indoors) bed("pink", "bandpass", 900, wind * 0.4, 0.8, 3.7, effects);
  if (around === "sea") {
    bed("pink", "lowpass", 1100, 0.3, 0.75, 6.4, from([0, 0, -24], effects, 14));
    bed("white", "highpass", 2600, 0.05, 0.9, 6.4, from([0, 0, -18], effects, 12));
  }
  if (around === "city") {
    bed("brown", "lowpass", 190, 0.5, 0.2, 4.4, effects);
    bed("pink", "bandpass", 480, 0.12, 0.6, 7.7, from([40, 1, 0], effects, 20));
  }
  const tone = (when: number, long: number, a: number, b: number, gain: number, to: AudioNode, shape: OscillatorType = "sine") => {
    const [osc, amp] = [ctx.createOscillator(), ctx.createGain()];
    osc.type = shape;
    osc.frequency.setValueAtTime(a, when);
    osc.frequency.exponentialRampToValueAtTime(b, when + long);
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(gain, when + long * 0.25);
    amp.gain.linearRampToValueAtTime(0, when + long);
    osc.connect(amp).connect(to);
    osc.start(when);
    osc.stop(when + long + 0.01);
  };
  const trees = around === "none" ? [] : landscape(world).filter((s) => s.kind === "pine" || s.kind === "leafy").slice(0, 40);
  if (trees.length > 0 && (mood === "day" || mood === "golden"))
    for (let t = 0.2 + rnd() * 0.6; t < seconds - 0.4; t += 0.6 + rnd() * 1.6) {
      const tree = trees[Math.floor(rnd() * trees.length)];
      const to = from([tree.at[0], tree.size[1] * 0.7, tree.at[2]], effects, 9);
      const pitch = 2600 + rnd() * 2200;
      for (let k = 0, n = 2 + Math.floor(rnd() * 4); k < n; k++) tone(Math.min(seconds - 0.1, t + k * 0.11), 0.07, pitch * (1 + rnd() * 0.12), pitch * (0.8 + rnd() * 0.5), 0.05, to);
    }
  if (trees.length > 0 && (mood === "night" || mood === "dusk"))
    for (let c = 0; c < 3; c++) {
      const tree = trees[Math.floor(rnd() * trees.length)];
      const to = from([tree.at[0], 0.2, tree.at[2]], effects, 9);
      const pitch = 4100 + c * 260;
      for (let t = rnd() * 0.5; t < seconds - 0.2; t += 0.62 + c * 0.07) for (let k = 0; k < 3; k++) tone(t + k * 0.045, 0.03, pitch, pitch * 1.01, 0.03, to);
    }

  // Voices come from the mouth of the person who speaks. A narrator is in the middle.
  for (const line of voices) {
    if (line.at >= seconds) continue;
    const src = ctx.createBufferSource();
    src.buffer = line.audio;
    const item = world.items.find((i) => i.id === line.who);
    if (item) {
      const mark = markOf(item, staging);
      const p = from([0, 0, 0], speech, 4);
      for (let i = 0; i <= steps; i++) {
        const { at } = placeAt(mark, i / steps);
        const when = (i / steps) * seconds;
        [p.positionX, p.positionY, p.positionZ].forEach((param, k) => {
          const v = at[k] + (k === 1 ? item.size[1] * 0.9 : 0);
          if (i === 0) param.setValueAtTime(v, 0);
          else param.linearRampToValueAtTime(v, when);
        });
      }
      src.connect(p);
    } else src.connect(speech);
    src.start(Math.max(0, line.at));
  }
  return ctx.startRendering();
}

/** The sound as a 16-bit WAV file. */
export function wav(sound: AudioBuffer): Blob {
  const [channels, frames] = [sound.numberOfChannels, sound.length];
  const bytes = new DataView(new ArrayBuffer(44 + frames * channels * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  bytes.setUint32(4, 36 + frames * channels * 2, true);
  word(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, channels, true);
  bytes.setUint32(24, sound.sampleRate, true);
  bytes.setUint32(28, sound.sampleRate * channels * 2, true);
  bytes.setUint16(32, channels * 2, true);
  bytes.setUint16(34, 16, true);
  word(36, "data");
  bytes.setUint32(40, frames * channels * 2, true);
  const data = Array.from({ length: channels }, (_, c) => sound.getChannelData(c));
  for (let i = 0; i < frames; i++) for (let c = 0; c < channels; c++) bytes.setInt16(44 + (i * channels + c) * 2, Math.max(-1, Math.min(1, data[c][i])) * 32767, true);
  return new Blob([bytes], { type: "audio/wav" });
}
