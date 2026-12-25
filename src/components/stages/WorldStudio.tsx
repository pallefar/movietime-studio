"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Film, Loader2, Pause, Play, Plus, Redo2, Trash2, Undo2, Upload, Video, Volume2, VolumeX, X } from "lucide-react";
import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { mediaUrl } from "@/lib/media-url";
import type { LabLine, SpeakerId } from "@/lib/shot-lab";
import { cameraAt, checkShot, floorAt, makeMove, markOf, moveLabel, routeLength, routeOf, setKey, stagingOf } from "@/lib/world/camera";
import { DIRECTORS, directFilm, suggest, type DirectorId, type ShotText, type Suggestion } from "@/lib/world/director";
import { INTERACTIONS, canCarry, interact, type InteractionId } from "@/lib/world/interact";
import { StageView } from "@/lib/world/render/stage-view";
import { shotSound, wav, type SpokenLine } from "@/lib/world/sound";
import { SETS, blockFilm, guessSet, kindName, newItem, starterWorld, type SetId } from "@/lib/world/starter";
import { ACTIONS, AROUNDS, KINDS, MOVES, SKIES, SURFACES, type Mark, type MoveId, type ShotCamera, type ShotStaging, type V3, type World, type WorldItem } from "@/lib/world/types";
import { WorldPlan } from "./WorldPlan";

interface FilmInfo {
  title: string;
  width: number;
  height: number;
  look: string;
  shots: Array<ShotText & { title: string }>;
  lines: LabLine[];
}

const LENSES = [18, 24, 28, 35, 50, 65, 85, 100, 135];
const STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11];
const SKY_NAMES: Record<(typeof SKIES)[number], string> = { day: "Clear day", golden: "Low golden sun", dusk: "Dusk", night: "Moonlight", overcast: "Overcast" };
const ACTION_NAMES: Record<(typeof ACTIONS)[number], string> = { stand: "Stands", walk: "Walks", run: "Runs", sit: "Sits", kneel: "Kneels", raise: "Raises an arm", talk: "Talks with the hands", reach: "Reaches out" };
const AROUND_NAMES: Record<(typeof AROUNDS)[number], string> = { none: "Nothing, open ground", fields: "Fields and trees", forest: "Forest", mountains: "Mountains", town: "Old town", city: "City", sea: "Coast and sea" };
const VOICES: Record<SpeakerId, string> = { narrator: "Narrator", hero: "Man", woman: "Woman", creature: "Creature" };
const LINKS: Record<ShotCamera["link"], string> = { none: "Ignores where they go", watch: "Turns to keep them in frame", travel: "Travels along with them" };

const FIELD = "w-full rounded-md border border-[#34363B] bg-[#17181B] px-2 py-1.5 text-xs text-[#F2F0EA] focus:border-[#F2F0EA] focus:outline-none";
const BUTTON =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[#34363B] bg-[#1E2024] px-2.5 py-1.5 text-xs font-medium text-[#F2F0EA] hover:border-[#8B8D93] disabled:opacity-40 disabled:hover:border-[#34363B]";
const ON = "border-[#E9704F] bg-[#3A211B] hover:border-[#E9704F]";
const PRIMARY = "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE3D26] disabled:opacity-40";
const HEAD = "text-xs font-semibold text-[#F2F0EA]";
const SMALL = "text-[11px] text-[#A5A7AD]";

const round = (n: number) => Math.round(n * 1000) / 1000;
const point = (v: THREE.Vector3): V3 => [round(v.x), round(v.y), round(v.z)];

function NumberBox({ label, value, step = 0.1, onChange }: { label: string; value: number; step?: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className={`block ${SMALL}`}>
      {label}
      <input
        type="number"
        step={step}
        value={draft ?? String(Math.round(value * 100) / 100)}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value !== "" && Number.isFinite(Number(e.target.value))) onChange(Number(e.target.value));
        }}
        onBlur={() => setDraft(null)}
        className={`${FIELD} mt-0.5`}
      />
    </label>
  );
}

function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show?: string; onChange: (n: number) => void }) {
  return (
    <label className={`block ${SMALL}`}>
      <span className="flex justify-between">
        {label} <span className="font-mono text-[#F2F0EA]">{show ?? value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[#E9704F]" />
    </label>
  );
}

/** The 3D set of a film: place things and people, move the camera, and film it as the layout of a shot. */
export function WorldStudio({ api, slug, shot: firstShot, onClose, onFilmed }: { api: string; slug: string; shot: number; onClose: () => void; onFilmed: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const view = useRef<StageView | null>(null);
  const orbit = useRef<OrbitControls | null>(null);
  const gizmo = useRef<TransformControls | null>(null);
  const draw = useRef<() => void>(() => {});
  const redraw = useRef(true);
  const busyRef = useRef(false);

  const [film, setFilm] = useState<FilmInfo | null>(null);
  const [world, setWorldState] = useState<World | null>(null);
  const [past, setPast] = useState<World[]>([]);
  const [future, setFuture] = useState<World[]>([]);
  const lastEdit = useRef({ key: "", at: 0 });
  const [n, setN] = useState(firstShot);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<"lens" | "walk" | "plan">("lens");
  const [picked, setPicked] = useState<string | null>(null);
  const [end, setEnd] = useState<"from" | "to">("from");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "failed">("saved");
  const [job, setJob] = useState<{ text: string; share: number } | null>(null);
  const stopJob = useRef(false);
  const [done, setDone] = useState<string | null>(null);
  const [traced, setTraced] = useState(true);
  const [heard, setHeard] = useState(true);
  const [levels, setLevels] = useState({ effects: 1, voices: 1 });
  const [doing, setDoing] = useState<InteractionId>("approach");
  const speaker = useRef<{ ctx: AudioContext; key: string; sound: AudioBuffer | null; playing: AudioBufferSourceNode | null } | null>(null);
  const spoken = useRef(new Map<string, AudioBuffer>());
  const [director, setDirector] = useState<DirectorId>("classical");
  const [ideas, setIdeas] = useState<Array<Suggestion & { src: string }> | null>(null);

  const aspect = film ? film.width / film.height : 1;
  const shot = film?.shots.find((s) => s.n === n) ?? null;
  const seconds = shot?.seconds ?? 3.5;
  const staging = useMemo(() => (world ? stagingOf(world, n) : null), [world, n]);
  const item = world?.items.find((i) => i.id === picked) ?? null;
  const order = film?.shots.findIndex((s) => s.n === n) ?? 0;
  const previous = world && film && order > 0 ? (world.shots[film.shots[order - 1].n] ?? null) : null;
  const problems = useMemo(
    () => (world && staging ? checkShot(world, staging, seconds, aspect, previous) : []),
    [world, staging, seconds, aspect, previous]
  );

  // The drawing code outside React reads the newest values from here.
  const live = useRef({ world, staging, t, seconds, aspect, mode, end, n, picked });
  live.current = { world, staging, t, seconds, aspect, mode, end, n, picked };

  // --- Changing the set --------------------------------------------------------------------------

  /** Quick changes of the same thing, such as dragging a slider, count as one step to undo. */
  const change = useCallback((key: string, make: (w: World) => World) => {
    const now = live.current.world;
    if (!now) return;
    const next = make(now);
    if (next === now) return;
    const merge = lastEdit.current.key === key && Date.now() - lastEdit.current.at < 900;
    lastEdit.current = { key, at: Date.now() };
    if (!merge) setPast((p) => [...p.slice(-60), now]);
    setFuture([]);
    live.current.world = next;
    setWorldState(next);
    setSaved("saving");
    setDone(null);
  }, []);
  const changeStaging = useCallback(
    (key: string, make: (s: ShotStaging, w: World) => ShotStaging) =>
      change(`${live.current.n}-${key}`, (w) => ({ ...w, shots: { ...w.shots, [live.current.n]: make(stagingOf(w, live.current.n), w) } })),
    [change]
  );
  const changeCamera = useCallback((key: string, patch: Partial<ShotCamera>) => changeStaging(key, (s) => ({ ...s, camera: { ...s.camera, ...patch } })), [changeStaging]);
  const changeItem = useCallback(
    (id: string, patch: Partial<WorldItem>) => change(`item-${id}-${Object.keys(patch).join()}`, (w) => ({ ...w, items: w.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
    [change]
  );
  const changeMark = useCallback(
    (id: string, patch: Partial<Mark>) =>
      changeStaging(`mark-${id}-${Object.keys(patch).join()}`, (s, w) => {
        const it = w.items.find((i) => i.id === id);
        return it ? { ...s, cast: { ...s.cast, [id]: { ...markOf(it, s), ...patch } } } : s;
      }),
    [changeStaging]
  );
  const travel = (from: World[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const to = from[from.length - 1];
    if (!to || !world) return;
    setFrom(from.slice(0, -1));
    setTo((x) => [...x, world]);
    lastEdit.current = { key: "", at: 0 };
    setWorldState(to);
    setSaved("saving");
  };

  // --- Loading and saving ------------------------------------------------------------------------

  useEffect(() => {
    let gone = false;
    void (async () => {
      const res = await fetch(`${api}/world?film=${encodeURIComponent(slug)}`, { cache: "no-store" }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (gone) return;
      if (!res?.ok || !data) return setError(data?.error || "The set could not be opened.");
      const info = data.film as FilmInfo;
      setFilm(info);
      if (data.world) return setWorldState(data.world as World);
      const text = info.shots.map((s) => `${s.scene} ${s.action}`).join(" ") + ` ${info.look}`;
      const first = starterWorld(guessSet(text), text, info.title);
      setWorldState(directFilm(blockFilm(first, info.shots), "classical", info.shots, info.width / info.height));
      setSaved("saving");
    })();
    return () => {
      gone = true;
    };
  }, [api, slug]);

  const save = useCallback(
    async (w: World) => {
      const res = await fetch(`${api}/world`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ film: slug, world: w }), keepalive: true }).catch(() => null);
      if (!res?.ok) {
        const data = await res?.json().catch(() => null);
        setSaved("failed");
        setError(data?.error || "The set could not be saved. Your changes are still here.");
        return false;
      }
      if (live.current.world === w) setSaved("saved");
      return true;
    },
    [api, slug]
  );
  useEffect(() => {
    if (!world || saved !== "saving") return;
    const timer = setTimeout(() => void save(world), 700);
    return () => clearTimeout(timer);
  }, [world, saved, save]);

  // --- The 3D view -------------------------------------------------------------------------------

  const loaded = Boolean(film && world);
  useEffect(() => {
    if (!loaded || !canvas.current || !frame.current) return;
    let gone = false;
    let raf = 0;
    const url = (file: string) => {
      const project = api.match(/projects\/([^/]+)/)![1];
      return mediaUrl(`projects/${project}/motion_guides/${slug}/${file}`)!;
    };
    const v = new StageView(canvas.current, url);
    v.onError = setError;
    const box = frame.current;
    const watch = new ResizeObserver(() => (redraw.current = true));
    void (async () => {
      try {
        await v.start();
      } catch (err) {
        console.error(err);
        return setError("This browser can't show the 3D set. Open Local Studio in Chrome, Edge or Safari 26.");
      }
      if (gone) return v.dispose();
      view.current = v;
      v.walk.position.set(9, 6, 12);
      const o = new OrbitControls(v.walk, canvas.current!);
      o.enableDamping = false;
      o.maxDistance = 200;
      o.addEventListener("change", () => (redraw.current = true));
      // Moving the view through the lens moves the film camera, and letting go saves it as a key.
      o.addEventListener("end", () => {
        const now = live.current;
        if (now.mode !== "lens" || !now.world || !now.staging) return;
        const pose = { position: point(v.lens.position), target: point(o.target), lens: cameraAt(now.world, now.staging, now.t, now.seconds).lens };
        changeStaging("fly", (s, w) => ({ ...s, camera: setKey(w, s, now.t, pose) }));
      });
      orbit.current = o;
      const g = new TransformControls(v.walk, canvas.current!);
      g.setSize(0.8);
      g.addEventListener("change", () => (redraw.current = true));
      g.addEventListener("dragging-changed", (e) => {
        o.enabled = !e.value;
        if (e.value) return;
        const now = live.current;
        const target = now.world?.items.find((i) => i.id === now.picked);
        if (!target || !g.object) return;
        const at = point(g.object.position);
        if (target.kind === "figure" || target.kind === "model") {
          const mark = markOf(target, now.staging ?? undefined);
          const still = Math.hypot(mark.to[0] - mark.from[0], mark.to[2] - mark.from[2]) < 0.05;
          changeMark(target.id, now.end === "to" ? { to: at } : still ? { from: at, to: at } : { from: at });
        } else changeItem(target.id, { at });
      });
      gizmo.current = g;
      v.helpers.add(g.getHelper());
      watch.observe(box);
      setReady(true);
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (!redraw.current || busyRef.current) return;
        redraw.current = false;
        draw.current();
      };
      loop();
    })();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      orbit.current?.dispose();
      gizmo.current?.dispose();
      view.current?.dispose();
      view.current = null;
    };
  }, [loaded, api, slug, changeItem, changeMark, changeStaging]);

  const lines = useRef<THREE.Group | null>(null);
  /** The camera, its path and the marks people walk between, seen from outside. */
  const sketch = useCallback((v: StageView, w: World, s: ShotStaging, now: number, secs: number, ratio: number) => {
    lines.current?.removeFromParent();
    lines.current?.traverse((o) => {
      const l = o as THREE.Line;
      l.geometry?.dispose();
      (l.material as THREE.Material | undefined)?.dispose();
    });
    const group = new THREE.Group();
    const path = (points: V3[], color: string) => {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color, depthTest: false, fog: false, toneMapped: false }));
      line.renderOrder = 10;
      group.add(line);
    };
    path(Array.from({ length: 41 }, (_, i) => cameraAt(w, s, i / 40, secs).position), "#ff7a50");
    for (const k of s.camera.keys) {
      const dotMesh = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: "#ff7a50", depthTest: false, fog: false, toneMapped: false }));
      dotMesh.position.set(...cameraAt(w, s, k.t, secs).position);
      group.add(dotMesh);
    }
    v.lens.updateMatrixWorld();
    const half = Math.tan((v.lens.fov * Math.PI) / 360) * 1.2;
    const corner = (x: number, y: number): V3 => new THREE.Vector3(x * half * ratio, y * half, -1.2).applyMatrix4(v.lens.matrixWorld).toArray() as V3;
    const eye = v.lens.position.toArray() as V3;
    const c = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    path([eye, c[0], c[1], eye, c[2], c[3], eye, c[0], c[3], c[2], c[1]], "#ffd8c8");
    for (const it of w.items) {
      const m = s.cast[it.id];
      if (m && Math.hypot(m.to[0] - m.from[0], m.to[2] - m.from[2]) > 0.05) path([m.from, m.to].map((p) => [p[0], p[1] + 0.04, p[2]] as V3), "#7cc4ff");
    }
    v.helpers.add(group);
    lines.current = group;
  }, []);

  draw.current = () => {
    const v = view.current;
    const now = live.current;
    const box = frame.current;
    const o = orbit.current;
    if (!v || !now.world || !now.staging || !box || !o) return;
    const flying = now.mode === "lens" && flyingRef.current;
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (w < 2 || h < 2) return;
    v.size(w, h, Math.min(2, window.devicePixelRatio || 1));
    if (!flying) {
      const pose = v.pose(now.world, now.staging, now.t, now.seconds, now.aspect);
      if (now.mode !== "walk") o.target.set(...pose.target);
    }
    if (now.mode === "walk") {
      v.walk.aspect = w / h;
      v.walk.updateProjectionMatrix();
      sketch(v, now.world, now.staging, now.t, now.seconds, now.aspect);
    }
    v.render(now.mode === "walk" ? "walk" : "lens");
  };
  /** While someone drags the view through the lens, the mouse has the camera. */
  const flyingRef = useRef(false);
  useEffect(() => {
    const o = orbit.current;
    if (!o) return;
    const go = () => (flyingRef.current = live.current.mode === "lens");
    const stop = () => {
      flyingRef.current = false;
      redraw.current = true;
    };
    o.addEventListener("start", go);
    o.addEventListener("end", stop);
    return () => {
      o.removeEventListener("start", go);
      o.removeEventListener("end", stop);
    };
  }, [ready]);

  useEffect(() => {
    const [v, o, g] = [view.current, orbit.current, gizmo.current];
    if (!v || !o || !g) return;
    o.object = mode === "walk" ? v.walk : v.lens;
    o.enabled = mode !== "plan";
    if (mode === "walk" && live.current.world && live.current.staging) {
      const pose = cameraAt(live.current.world, live.current.staging, live.current.t, live.current.seconds);
      o.target.set(...pose.target);
      o.update();
    }
    redraw.current = true;
  }, [mode, ready]);

  // Build what changed, then draw.
  useEffect(() => {
    if (!ready || !world || !view.current) return;
    void view.current.sync(world).then(() => {
      redraw.current = true;
    });
    redraw.current = true;
  }, [world, ready]);
  useEffect(() => {
    redraw.current = true;
  }, [t, n, end, seconds, aspect]);

  // The handle for moving the chosen thing.
  useEffect(() => {
    const [v, g] = [view.current, gizmo.current];
    if (!v || !g || !world) return;
    let current = true;
    void v.sync(world).then(() => {
      if (!current) return;
      const object = picked && mode === "walk" ? v.objectOf(picked) : null;
      if (object) g.attach(object);
      else g.detach();
      redraw.current = true;
    });
    return () => {
      current = false;
    };
  }, [picked, mode, world, ready]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const start = (t >= 0.995 ? 0 : t) * seconds;
    const from = performance.now() - start * 1000;
    const s = speaker.current;
    let source: AudioBufferSourceNode | null = null;
    if (heard && s?.sound) {
      source = s.ctx.createBufferSource();
      source.buffer = s.sound;
      source.connect(s.ctx.destination);
      source.start(0, start);
    }
    const tick = () => {
      const share = (performance.now() - from) / 1000 / seconds;
      setT(Math.min(1, share));
      if (share < 1) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      source?.stop();
    };
    // Playing starts from where the slider stood.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, seconds]);

  // --- Sound -------------------------------------------------------------------------------------

  useEffect(() => () => void speaker.current?.ctx.close(), []);
  const saveLines = (lines: LabLine[]) => {
    setFilm((f) => f && { ...f, lines });
    return fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ film: slug, action: "lines", lines }) })
      .then((res) => {
        if (!res.ok) throw new Error();
        onFilmed();
        return true;
      })
      .catch(() => {
        setError("The spoken lines could not be saved.");
        return false;
      });
  };

  /** The lines of this shot, spoken. A line that can't be recorded is left out, and the reason is shown. */
  const speak = async (ctx: BaseAudioContext): Promise<SpokenLine[]> => {
    const out: SpokenLine[] = [];
    for (const line of film?.lines.filter((l) => l.shot === n && l.text.trim()) ?? []) {
      const key = JSON.stringify([line.speaker, line.text]);
      let audio = spoken.current.get(key);
      if (!audio) {
        const res = await fetch(`${api}/world/voice`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ film: slug, line: line.id }) }).catch(() => null);
        if (!res?.ok) {
          setError((await res?.json().catch(() => null))?.error || "A line could not be spoken.");
          continue;
        }
        audio = await ctx.decodeAudioData(await res.arrayBuffer());
        spoken.current.set(key, audio);
      }
      out.push({ at: line.at, who: line.who ?? null, audio });
    }
    return out;
  };

  const [tuning, setTuning] = useState(false);
  const play = async () => {
    if (playing) return setPlaying(false);
    if (heard && world && staging) {
      const key = JSON.stringify([world, n, seconds, levels, film?.lines.filter((l) => l.shot === n)]);
      const s = (speaker.current ??= { ctx: new AudioContext(), key: "", sound: null, playing: null });
      if (s.key !== key) {
        setTuning(true);
        try {
          s.sound = await shotSound(world, staging, seconds, await speak(s.ctx), levels);
          s.key = key;
        } catch (err) {
          console.error(err);
          s.sound = null;
          setError("The sound of this shot could not be made.");
        } finally {
          setTuning(false);
        }
      }
      await s.ctx.resume();
    }
    setPlaying(true);
  };

  // --- Filming -----------------------------------------------------------------------------------

  const run = async (work: (v: StageView, w: World) => Promise<void>) => {
    const v = view.current;
    const w = live.current.world;
    if (!v || !w || busyRef.current) return;
    setPlaying(false);
    setError(null);
    setDone(null);
    stopJob.current = false;
    busyRef.current = true;
    try {
      await v.sync(w);
      await work(v, w);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      busyRef.current = false;
      redraw.current = true;
      setJob(null);
    }
  };

  const filmShot = () =>
    run(async (v, w) => {
      if (!film || !staging) return;
      setJob({ text: "Filming the set", share: 0 });
      if (!(await save(w))) return;
      const step = (text: string) => (share: number) => {
        setJob({ text, share });
        return !stopJob.current;
      };
      const frames = await v.film(w, staging, seconds, film.width, film.height, step("Filming the set"));
      if (!frames) return;
      let still: Blob | null = null;
      if (traced) {
        still = await v.still(w, staging, seconds, film.width, film.height, 200, (share, text) => step(text)(share));
        if (!still) return;
      }
      setJob({ text: "Saving the layout", share: 1 });
      const form = new FormData();
      form.set("film", slug);
      form.set("shot", String(n));
      frames.layout.forEach((b, i) => form.append("layout", b, `${i}.jpg`));
      frames.depth.forEach((b, i) => form.append("depth", b, `${i}.png`));
      if (still) form.set("still", still, "still.png");
      if (heard) {
        setJob({ text: "Recording the sound", share: 1 });
        const voices = await speak(new OfflineAudioContext(2, 1, 48000));
        form.set("mix", wav(await shotSound(w, staging, seconds, voices, levels)), "mix.wav");
        form.set("effects", wav(await shotSound(w, staging, seconds, [], levels)), "effects.wav");
      }
      const res = await fetch(`${api}/world/layout`, { method: "POST", body: form }).catch(() => null);
      if (!res?.ok) throw new Error((await res?.json().catch(() => null))?.error || "The layout could not be saved.");
      setDone(`Shot ${n} is filmed. Its layout${heard ? ", sound" : ""} and depth guide are in the Shot Lab.`);
      onFilmed();
    });

  const askDirector = (id: DirectorId) =>
    run(async (v, w) => {
      if (!film || !shot) return;
      const found = suggest(w, id, shot, aspect, previous);
      const height = aspect < 1 ? 300 : 170;
      const out: Array<Suggestion & { src: string }> = [];
      for (const idea of found) {
        const blob = await v.thumbnail(w, idea.staging, 0.5, seconds, Math.round(height * aspect), height);
        out.push({ ...idea, src: URL.createObjectURL(blob) });
      }
      setIdeas((old) => {
        old?.forEach((o) => URL.revokeObjectURL(o.src));
        return out;
      });
    });

  // --- Screen ------------------------------------------------------------------------------------

  const cam = staging?.camera;
  const pose = world && staging ? cameraAt(world, staging, t, seconds) : null;
  const mark = item && staging ? markOf(item, staging) : null;
  const person = item?.kind === "figure" || item?.kind === "model";
  const moving = Boolean(mark && (Math.hypot(mark.to[0] - mark.from[0], mark.to[2] - mark.from[2]) > 0.05 || mark.via?.length));
  const partners = (world?.items ?? []).filter((i) => {
    if (!item || i.id === item.id) return false;
    const { with: kind } = INTERACTIONS[doing];
    if (doing === "carry") return canCarry(i);
    return kind === "figure" ? i.kind === "figure" : kind === "thing" ? !["figure", "water", "hills", "fire", "tree"].includes(i.kind) : i.kind !== "hills" && i.kind !== "water";
  });
  const said = film?.lines.filter((l) => l.shot === n) ?? [];
  const people = world?.items.filter((i) => i.kind === "figure" || i.kind === "model") ?? [];
  const useMove = (move: MoveId) => {
    if (!pose || !cam) return;
    const start = world ? cameraAt(world, staging!, 0, seconds) : pose;
    changeCamera("move", { move, keys: makeMove(move, { t: 0, position: start.position, target: start.target, lens: start.lens }, seconds) });
    setT(0);
    setPlaying(move !== "static");
  };
  const setLens = (lens: number) =>
    changeStaging("lens", (s) => ({ ...s, camera: s.camera.move === "custom" ? { ...s.camera, keys: s.camera.keys.map((k) => (Math.abs(k.t - t) < 0.03 || s.camera.keys.length === 1 ? { ...k, lens } : k)) } : { ...s.camera, keys: s.camera.keys.map((k) => ({ ...k, lens: (k.lens * lens) / s.camera.keys[0].lens })) } }));

  const close = async () => {
    if (world && saved !== "saved" && !(await save(world))) return;
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="3D set" className="fixed inset-0 z-50 flex flex-col bg-[#101114] text-[#F2F0EA]">
      <header className="flex flex-wrap items-center gap-2 border-b border-[#2A2C31] px-4 py-2.5">
        <h2 className="mr-1 text-sm font-semibold">3D set</h2>
        <select aria-label="Shot" value={n} disabled={Boolean(job)} onChange={(e) => { setN(Number(e.target.value)); setT(0); setIdeas(null); setDone(null); }} className={`${FIELD} w-auto max-w-[240px]`}>
          {film?.shots.map((s) => (
            <option key={s.n} value={s.n}>
              Shot {s.n}
              {s.title ? `: ${s.title}` : ""}
            </option>
          ))}
        </select>
        <div role="group" aria-label="View" className="flex">
          <button type="button" aria-pressed={mode === "lens"} onClick={() => setMode("lens")} className={`${BUTTON} rounded-r-none ${mode === "lens" ? ON : ""}`}>
            <Video className="h-3 w-3" /> Through the camera
          </button>
          <button type="button" aria-pressed={mode === "walk"} onClick={() => setMode("walk")} className={`${BUTTON} -ml-px rounded-none ${mode === "walk" ? ON : ""}`}>
            Around the set
          </button>
          <button type="button" aria-pressed={mode === "plan"} onClick={() => setMode("plan")} className={`${BUTTON} -ml-px rounded-l-none ${mode === "plan" ? ON : ""}`}>
            From above
          </button>
        </div>
        <button type="button" aria-label="Undo" title="Undo" disabled={past.length === 0 || Boolean(job)} onClick={() => travel(past, setPast, setFuture)} className={BUTTON}>
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button type="button" aria-label="Redo" title="Redo" disabled={future.length === 0 || Boolean(job)} onClick={() => travel(future, setFuture, setPast)} className={BUTTON}>
          <Redo2 className="h-3.5 w-3.5" />
        </button>
        <span className={SMALL} aria-live="polite">
          {saved === "saved" ? "Saved" : saved === "saving" ? "Saving" : "Not saved"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <label className={`flex items-center gap-1.5 ${SMALL}`} title="Traces real light for the first frame, which the painter starts from. Takes up to a few minutes.">
            <input type="checkbox" checked={traced} onChange={(e) => setTraced(e.target.checked)} className="accent-[#E9704F]" /> Realistic light in the first frame
          </label>
          {job ? (
            <button type="button" onClick={() => (stopJob.current = true)} className={BUTTON}>
              Stop
            </button>
          ) : (
            <button type="button" disabled={!ready} onClick={filmShot} className={PRIMARY}>
              <Film className="h-3.5 w-3.5" /> Film this shot
            </button>
          )}
          <button type="button" aria-label="Close the 3D set" disabled={Boolean(job)} onClick={close} className={BUTTON}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {(error || done || job) && (
        <div role={error ? "alert" : "status"} className={`flex items-center gap-2 px-4 py-2 text-xs ${error ? "bg-[#4A1D15]" : "bg-[#1C2A22]"}`}>
          {error ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> : job ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <Check className="h-3.5 w-3.5 shrink-0" />}
          <span>{error || (job ? `${job.text}, ${Math.round(job.share * 100)}%` : done)}</span>
          {!job && (
            <button type="button" onClick={() => { setError(null); setDone(null); }} className="ml-auto text-[11px] font-semibold hover:underline">
              Dismiss
            </button>
          )}
        </div>
      )}

      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[260px_minmax(0,1fr)_300px] lg:overflow-hidden">
        <aside aria-label="Set" className="order-2 space-y-5 border-[#2A2C31] p-4 lg:order-1 lg:overflow-y-auto lg:border-r">
          {world && (
            <>
              <section className="space-y-2">
                <h3 className={HEAD}>Set</h3>
                <select
                  aria-label="Start from a ready set"
                  value=""
                  onChange={(e) => {
                    const id = e.target.value as SetId;
                    const text = film!.shots.map((s) => `${s.scene} ${s.action}`).join(" ");
                    change("starter", (w) => directFilm(blockFilm({ ...starterWorld(id, text, w.name), light: w.light }, film!.shots), director, film!.shots, aspect));
                    setPicked(null);
                    setIdeas(null);
                  }}
                  className={FIELD}
                >
                  <option value="">Start over from a ready set</option>
                  {Object.entries(SETS).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <ul className="max-h-52 space-y-0.5 overflow-y-auto">
                  {world.items.map((i) => (
                    <li key={i.id}>
                      <button
                        type="button"
                        aria-pressed={picked === i.id}
                        onClick={() => {
                          setPicked(picked === i.id ? null : i.id);
                          if (picked !== i.id && mode === "lens") setMode("walk");
                        }}
                        className={`w-full truncate rounded px-2 py-1 text-left text-xs ${picked === i.id ? "bg-[#3A211B]" : "hover:bg-[#1E2024]"}`}
                      >
                        {i.name}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-1.5">
                  <select
                    aria-label="Add to the set"
                    value=""
                    onChange={(e) => {
                      const kind = e.target.value as WorldItem["kind"];
                      const o = orbit.current?.target;
                      // A step to the side when someone already stands there.
                      const taken = (at: number) => world.items.some((i) => Math.hypot(i.at[0] - at, i.at[2] - (o?.z ?? 0)) < 0.6 && i.kind === "figure");
                      let x = round(o?.x ?? 0);
                      while (kind === "figure" && taken(x)) x += 1.1;
                      const z = round(o?.z ?? 0);
                      const made = newItem(kind, world.items, { at: [x, round(floorAt(world, x, z, (o?.y ?? 0) + 0.5)), z] });
                      change("add", (w) => ({ ...w, items: [...w.items, made] }));
                      setPicked(made.id);
                      setMode("walk");
                    }}
                    className={FIELD}
                  >
                    <option value="">Add something</option>
                    {KINDS.filter((k) => k !== "model").map((k) => (
                      <option key={k} value={k}>
                        {kindName(k)}
                      </option>
                    ))}
                  </select>
                  <label className={`${BUTTON} cursor-pointer focus-within:border-[#F2F0EA]`} title="A character, creature or prop saved as .glb, for example from Blender">
                    <Upload className="h-3 w-3" /> Model
                    <input
                      type="file"
                      accept=".glb"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        const form = new FormData();
                        form.set("film", slug);
                        form.set("file", file);
                        const res = await fetch(`${api}/world`, { method: "POST", body: form }).catch(() => null);
                        const data = await res?.json().catch(() => null);
                        if (!res?.ok) return setError(data?.error || "The model could not be added.");
                        const made = newItem("model", live.current.world!.items, { file: data.file, name: file.name.replace(/\.glb$/i, "").slice(0, 60) || "Model" });
                        change("add", (w) => ({ ...w, items: [...w.items, made] }));
                        setPicked(made.id);
                        setMode("walk");
                      }}
                    />
                  </label>
                </div>
              </section>

              {item && mark && (
                <section className="space-y-2 border-t border-[#2A2C31] pt-4">
                  <div className="flex items-center gap-1.5">
                    <input aria-label="Name" value={item.name} maxLength={60} onChange={(e) => e.target.value.trim() && changeItem(item.id, { name: e.target.value })} className={FIELD} />
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => {
                        change("remove", (w) => ({
                          ...w,
                          items: w.items.filter((i) => i.id !== item.id),
                          shots: Object.fromEntries(
                            Object.entries(w.shots).map(([k, s]) => {
                              const { [item.id]: _gone, ...cast } = s.cast;
                              const left = Object.fromEntries(
                                Object.entries(cast).map(([who, m]) => [who, { ...m, ...(m.look === item.id ? { look: null } : {}), ...(m.carry === item.id ? { carry: null, giveTo: null } : {}), ...(m.giveTo === item.id ? { giveTo: null } : {}) }])
                              );
                              return [k, { cast: left, camera: s.camera.subject === item.id ? { ...s.camera, subject: null, link: "none" as const } : s.camera }];
                            })
                          ),
                        }));
                        setPicked(null);
                      }}
                      className={BUTTON}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {person && (
                    <>
                      <label className={`block ${SMALL}`}>
                        In shot {n}
                        <select value={mark.action} onChange={(e) => changeMark(item.id, { action: e.target.value as Mark["action"] })} className={`${FIELD} mt-0.5`}>
                          {ACTIONS.map((a) => (
                            <option key={a} value={a}>
                              {ACTION_NAMES[a]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div role="group" aria-label="Which place to move" className="flex">
                        {(["from", "to"] as const).map((side) => (
                          <button
                            key={side}
                            type="button"
                            aria-pressed={end === side}
                            onClick={() => {
                              setEnd(side);
                              setT(side === "from" ? 0 : 1);
                              if (mode === "lens") setMode("walk");
                            }}
                            className={`${BUTTON} flex-1 ${side === "from" ? "rounded-r-none" : "-ml-px rounded-l-none"} ${end === side ? ON : ""}`}
                          >
                            {side === "from" ? "Starts here" : "Ends here"}
                          </button>
                        ))}
                      </div>
                      {moving && (
                        <>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={(mark.via?.length ?? 0) >= 8}
                              onClick={() => {
                                // The new point goes in the longest stretch, a step to the side, so it can be seen and dragged.
                                const stops = routeOf(mark);
                                const long = (i: number) => Math.hypot(stops[i + 1][0] - stops[i][0], stops[i + 1][2] - stops[i][2]);
                                const at = stops.slice(1).reduce((best, _, i) => (long(i) > long(best) ? i : best), 0);
                                const [a, b] = [stops[at], stops[at + 1]];
                                const side = Math.min(1, long(at) * 0.2) / Math.max(0.01, long(at));
                                const point: V3 = [round((a[0] + b[0]) / 2 - (b[2] - a[2]) * side), a[1], round((a[2] + b[2]) / 2 + (b[0] - a[0]) * side)];
                                const via = [...(mark.via ?? [])];
                                via.splice(at, 0, point);
                                changeMark(item.id, { via });
                                setMode("plan");
                              }}
                              className={`${BUTTON} flex-1`}
                            >
                              <Plus className="h-3 w-3" /> Bend the way
                            </button>
                            {(mark.via?.length ?? 0) > 0 && (
                              <button type="button" onClick={() => changeMark(item.id, { via: [] })} className={BUTTON}>
                                Straight
                              </button>
                            )}
                          </div>
                          <p className={SMALL}>{(routeLength(mark) / Math.max(0.1, ((mark.end ?? 1) - (mark.start ?? 0)) * seconds)).toFixed(1)} metres a second. A calm walk is about 1.4, a run 3 to 6.</p>
                          <Slider label="Sets off after" value={mark.start ?? 0} min={0} max={0.9} step={0.05} show={`${((mark.start ?? 0) * seconds).toFixed(1)} s`} onChange={(start) => changeMark(item.id, { start, end: Math.max(start + 0.05, mark.end ?? 1) })} />
                          <Slider label="Arrives at" value={mark.end ?? 1} min={0.1} max={1} step={0.05} show={`${((mark.end ?? 1) * seconds).toFixed(1)} s`} onChange={(end) => changeMark(item.id, { end, start: Math.min(end - 0.05, mark.start ?? 0) })} />
                          {(mark.end ?? 1) < 1 && (
                            <label className={`block ${SMALL}`}>
                              Then
                              <select value={mark.then ?? "stand"} onChange={(e) => changeMark(item.id, { then: e.target.value as Mark["action"] })} className={`${FIELD} mt-0.5`}>
                                {ACTIONS.filter((a) => a !== "walk" && a !== "run").map((a) => (
                                  <option key={a} value={a}>
                                    {ACTION_NAMES[a]}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </>
                      )}
                      {item.kind === "figure" && (
                        <>
                          <label className={`block ${SMALL}`}>
                            Looks at
                            <select value={mark.look ?? ""} onChange={(e) => changeMark(item.id, { look: e.target.value || null })} className={`${FIELD} mt-0.5`}>
                              <option value="">Straight ahead</option>
                              {world.items.filter((i) => i.id !== item.id).map((i) => (
                                <option key={i.id} value={i.id}>
                                  {i.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="space-y-1.5 rounded-md border border-[#34363B] p-2">
                            <span className={SMALL}>Let {item.name}</span>
                            <select aria-label="Interaction" value={doing} onChange={(e) => setDoing(e.target.value as InteractionId)} className={FIELD}>
                              {Object.entries(INTERACTIONS).map(([id, x]) => (
                                <option key={id} value={id}>
                                  {x.label.toLowerCase()}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="With whom or what"
                              value=""
                              disabled={partners.length === 0}
                              onChange={(e) => {
                                const other = e.target.value;
                                changeStaging("interact", (s, w) => interact(w, s, item.id, other, doing, seconds));
                                setT(0);
                              }}
                              className={FIELD}
                            >
                              <option value="">{partners.length > 0 ? "Choose with whom or what" : INTERACTIONS[doing].with === "figure" ? "Add another person first" : "Add a small thing first"}</option>
                              {partners.map((i) => (
                                <option key={i.id} value={i.id}>
                                  {i.name}
                                </option>
                              ))}
                            </select>
                            {mark.carry && (
                              <p className={SMALL}>
                                Holds {world.items.find((i) => i.id === mark.carry)?.name ?? "something"}.{" "}
                                <button type="button" onClick={() => changeMark(item.id, { carry: null, giveTo: null })} className="font-semibold text-[#F2F0EA] hover:underline">
                                  Put it down
                                </button>
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </>
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["Left, right", "Height", "Front, back"] as const).map((label, axis) => {
                      const at = person ? mark[end] : item.at;
                      return (
                        <NumberBox
                          key={label}
                          label={label}
                          value={at[axis]}
                          onChange={(value) => {
                            const next = [...at] as V3;
                            next[axis] = value;
                            if (!person) return changeItem(item.id, { at: next });
                            const same = mark.from.every((x, i) => x === mark.to[i]);
                            changeMark(item.id, end === "to" ? { to: next } : same ? { from: next, to: next } : { from: next });
                          }}
                        />
                      );
                    })}
                    {(["Width", "Tall", "Deep"] as const).map((label, axis) => (
                      <NumberBox
                        key={label}
                        label={label}
                        value={item.size[axis]}
                        onChange={(value) => {
                          if (value < 0.02) return;
                          const next = [...item.size] as V3;
                          next[axis] = value;
                          changeItem(item.id, { size: next });
                        }}
                      />
                    ))}
                  </div>
                  <Slider label="Turned" value={Math.round(person ? mark.yaw : item.yaw)} min={-180} max={180} step={5} show={`${Math.round(person ? mark.yaw : item.yaw)}°`} onChange={(yaw) => (person ? changeMark(item.id, { yaw }) : changeItem(item.id, { yaw }))} />
                  {!["model", "water", "fire", "tree", "figure"].includes(item.kind) && (
                    <label className={`block ${SMALL}`}>
                      Made of
                      <select value={item.surface} onChange={(e) => changeItem(item.id, { surface: e.target.value as WorldItem["surface"] })} className={`${FIELD} mt-0.5 capitalize`}>
                        {SURFACES.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {item.kind === "figure" && (
                    <label className={`block ${SMALL}`}>
                      Wears
                      <select value={item.outfit ?? "plain"} onChange={(e) => changeItem(item.id, { outfit: e.target.value as WorldItem["outfit"] })} className={`${FIELD} mt-0.5`}>
                        <option value="plain">Plain clothes</option>
                        <option value="cloak">A cloak</option>
                        <option value="robe">A robe or long dress</option>
                      </select>
                    </label>
                  )}
                  {item.kind !== "model" && item.kind !== "fire" && (
                    <div className={`flex items-center gap-2 ${SMALL}`}>
                      <label className="flex items-center gap-2">
                        Colour
                        <input type="color" value={item.color ?? "#8a8178"} onChange={(e) => changeItem(item.id, { color: e.target.value })} className="h-6 w-9 rounded border border-[#34363B] bg-transparent" />
                      </label>
                      {item.color && (
                        <button type="button" onClick={() => changeItem(item.id, { color: null })} className="font-semibold text-[#F2F0EA] hover:underline">
                          Use its own colour
                        </button>
                      )}
                    </div>
                  )}
                </section>
              )}

              <section className="space-y-2 border-t border-[#2A2C31] pt-4">
                <h3 className={HEAD}>World, light and ground</h3>
                <label className={`block ${SMALL}`}>
                  All around the set
                  <select value={world.around ?? "none"} onChange={(e) => change("around", (w) => ({ ...w, around: e.target.value as World["around"] }))} className={`${FIELD} mt-0.5`}>
                    {AROUNDS.map((x) => (
                      <option key={x} value={x}>
                        {AROUND_NAMES[x]}
                      </option>
                    ))}
                  </select>
                </label>
                <select aria-label="Sky" value={world.light.mood} onChange={(e) => change("mood", (w) => ({ ...w, light: { ...w.light, mood: e.target.value as World["light"]["mood"] } }))} className={FIELD}>
                  {SKIES.map((x) => (
                    <option key={x} value={x}>
                      {SKY_NAMES[x]}
                    </option>
                  ))}
                </select>
                <Slider label={world.light.mood === "night" ? "Moon direction" : "Sun direction"} value={world.light.azimuth} min={0} max={360} step={5} show={`${world.light.azimuth}°`} onChange={(azimuth) => change("azimuth", (w) => ({ ...w, light: { ...w.light, azimuth } }))} />
                <Slider label="Mist" value={world.light.haze} min={0} max={1} step={0.05} onChange={(haze) => change("haze", (w) => ({ ...w, light: { ...w.light, haze } }))} />
                <Slider label="Brightness" value={world.light.exposure} min={0.3} max={2.5} step={0.05} onChange={(exposure) => change("exposure", (w) => ({ ...w, light: { ...w.light, exposure } }))} />
                <label className={`block ${SMALL}`}>
                  Ground
                  <select value={world.ground} onChange={(e) => change("ground", (w) => ({ ...w, ground: e.target.value as World["ground"] }))} className={`${FIELD} mt-0.5 capitalize`}>
                    {SURFACES.filter((x) => x !== "cloth" && x !== "metal").map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </section>
            </>
          )}
        </aside>

        <main className="order-1 flex min-h-[60vh] min-w-0 flex-col lg:order-2 lg:min-h-0">
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-3" style={{ containerType: "size" }}>
            {mode === "plan" && world && staging && (
              <WorldPlan
                world={world}
                staging={staging}
                t={t}
                seconds={seconds}
                aspect={aspect}
                picked={picked}
                onPick={setPicked}
                onItem={(id, at) => changeItem(id, { at })}
                onMark={changeMark}
                onCamera={(camera) => changeStaging("plan-camera", (s) => ({ ...s, camera }))}
                onMoment={(x) => { setPlaying(false); setT(x); }}
              />
            )}
            <div
              ref={frame}
              className={mode === "plan" ? "pointer-events-none absolute bottom-3 right-3 overflow-hidden rounded border border-[#8B8D93] bg-black" : "relative overflow-hidden bg-black"}
              style={mode === "plan" ? { aspectRatio: String(aspect), width: `min(38cqw, calc(42cqh * ${aspect}))` } : mode === "lens" ? { aspectRatio: String(aspect), width: `min(100cqw, calc(100cqh * ${aspect}))` } : { width: "100cqw", height: "100cqh" }}
            >
              <canvas
                ref={canvas}
                aria-label={mode === "lens" ? "The set through the film camera. Drag to move the camera." : mode === "plan" ? "What the film camera sees" : "The set from outside"}
                className="absolute inset-0 h-full w-full touch-none"
                onPointerDown={(e) => {
                  const start = [e.clientX, e.clientY];
                  const target = e.currentTarget;
                  const up = (u: PointerEvent) => {
                    if (Math.hypot(u.clientX - start[0], u.clientY - start[1]) > 4 || mode !== "walk" || gizmo.current?.dragging || gizmo.current?.axis) return;
                    const r = target.getBoundingClientRect();
                    const hit = view.current?.pick(((u.clientX - r.left) / r.width) * 2 - 1, 1 - ((u.clientY - r.top) / r.height) * 2, view.current.walk);
                    setPicked(hit ?? null);
                  };
                  window.addEventListener("pointerup", up, { once: true });
                }}
              />
              {mode === "lens" && (
                <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25">
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white" />
                </div>
              )}
              {!ready && !error && (
                <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs">
                  <Loader2 className="h-4 w-4 animate-spin" /> Building the set
                </div>
              )}
            </div>
          </div>
          <div className="space-y-2 border-t border-[#2A2C31] px-4 py-3">
            <div className="flex items-center gap-3">
              <button type="button" aria-label={playing ? "Pause" : "Play the shot"} disabled={!ready || Boolean(job) || tuning} onClick={() => void play()} className={BUTTON}>
                {tuning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <div className="relative flex-1">
                <input type="range" aria-label="Moment in the shot" min={0} max={1} step={0.005} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} className="w-full accent-[#E9704F]" />
                <div className="relative mx-2 h-3">
                  {cam?.keys.map((k) => (
                    <button
                      key={k.t}
                      type="button"
                      aria-label={`Go to the camera key at ${(k.t * seconds).toFixed(1)} seconds`}
                      onClick={() => { setPlaying(false); setT(k.t); }}
                      className={`absolute top-0 h-2.5 w-2.5 -translate-x-1/2 rotate-45 ${Math.abs(k.t - t) < 0.03 ? "bg-[#E9704F]" : "bg-[#8B8D93]"}`}
                      style={{ left: `${k.t * 100}%` }}
                    />
                  ))}
                </div>
              </div>
              <span className="w-20 text-right font-mono text-[11px] text-[#A5A7AD]">
                {(t * seconds).toFixed(1)} / {seconds} s
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={!pose} onClick={() => pose && changeStaging("key", (s, w) => ({ ...s, camera: setKey(w, s, t, pose) }))} className={BUTTON}>
                <Plus className="h-3 w-3" /> Key here
              </button>
              <button type="button" disabled={!cam || cam.keys.length < 2 || !cam.keys.some((k) => Math.abs(k.t - t) < 0.03)} onClick={() => cam && changeCamera("unkey", { keys: cam.keys.filter((k) => Math.abs(k.t - t) >= 0.03), move: "custom" })} className={BUTTON}>
                Remove this key
              </button>
              <span className={SMALL}>
                {mode === "lens" ? "Drag to circle, scroll to move closer, right-drag to slide. Letting go saves a camera key at this moment." : mode === "plan" ? "Drag people, the points on their way, the camera and the round point it looks at. Scroll to zoom." : "Click a thing to move it. The orange line is the path of the camera."}
              </span>
            </div>
            <ul className="space-y-1" aria-label="Checks">
              {problems.map((p) => (
                <li key={p.text} className={`flex items-start gap-1.5 text-xs ${p.level === "fix" ? "text-[#FF9C80]" : "text-[#E5C77A]"}`}>
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {p.text}
                </li>
              ))}
              {problems.length === 0 && ready && (
                <li className="flex items-center gap-1.5 text-xs text-[#8FC9A3]">
                  <Check className="h-3 w-3" /> The subject stays in frame, and nothing is in the way.
                </li>
              )}
            </ul>
          </div>
        </main>

        <aside aria-label="Camera" className="order-3 space-y-5 border-[#2A2C31] p-4 lg:overflow-y-auto lg:border-l">
          {world && cam && pose && (
            <>
              <section className="space-y-2">
                <h3 className={HEAD}>Camera move</h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(MOVES) as MoveId[]).map((m) => (
                    <button key={m} type="button" aria-pressed={cam.move === m} onClick={() => useMove(m)} className={`${BUTTON} ${cam.move === m ? ON : ""}`}>
                      {MOVES[m]}
                    </button>
                  ))}
                </div>
                <p className={SMALL}>Now: {moveLabel(cam)}. A move starts from the first frame.</p>
                <label className={`block ${SMALL}`}>
                  Speed
                  <select value={cam.ease} onChange={(e) => changeCamera("ease", { ease: e.target.value as ShotCamera["ease"] })} className={`${FIELD} mt-0.5`}>
                    <option value="smooth">Starts and stops gently</option>
                    <option value="linear">Already moving at the cut</option>
                  </select>
                </label>
                <Slider label="Handheld" value={cam.handheld} min={0} max={1} step={0.05} onChange={(handheld) => changeCamera("handheld", { handheld })} />
              </section>
              <section className="space-y-2 border-t border-[#2A2C31] pt-4">
                <h3 className={HEAD}>Lens</h3>
                <div className="flex flex-wrap gap-1">
                  {LENSES.map((mm) => (
                    <button key={mm} type="button" aria-pressed={Math.round(pose.lens) === mm} onClick={() => setLens(mm)} className={`${BUTTON} px-2 ${Math.round(pose.lens) === mm ? ON : ""}`}>
                      {mm}
                    </button>
                  ))}
                </div>
                <p className={SMALL}>{Math.round(pose.lens)} mm full frame. A longer lens brings the background closer.</p>
                <label className={`block ${SMALL}`}>
                  Background blur
                  <select value={cam.fstop} onChange={(e) => changeCamera("fstop", { fstop: Number(e.target.value) })} className={`${FIELD} mt-0.5`}>
                    {STOPS.map((f) => (
                      <option key={f} value={f}>
                        f/{f}
                        {f <= 2 ? ", very soft" : f >= 8 ? ", all sharp" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <p className={SMALL}>The blur shows in the realistic first frame.</p>
              </section>
              <section className="space-y-2 border-t border-[#2A2C31] pt-4">
                <h3 className={HEAD}>Subject</h3>
                <select aria-label="Subject of the shot" value={cam.subject ?? ""} onChange={(e) => changeCamera("subject", { subject: e.target.value || null, ...(e.target.value ? {} : { link: "none" as const }) })} className={FIELD}>
                  <option value="">Nobody in particular</option>
                  {world.items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                {cam.subject && (
                  <select aria-label="What the camera does when the subject moves" value={cam.link} onChange={(e) => changeCamera("link", { link: e.target.value as ShotCamera["link"] })} className={FIELD}>
                    {Object.entries(LINKS).map(([id, text]) => (
                      <option key={id} value={id}>
                        {text}
                      </option>
                    ))}
                  </select>
                )}
              </section>
              <section className="space-y-2 border-t border-[#2A2C31] pt-4">
                <div className="flex items-center justify-between">
                  <h3 className={HEAD}>Sound and voices</h3>
                  <button type="button" aria-pressed={heard} onClick={() => { setPlaying(false); setHeard((x) => !x); }} className={BUTTON}>
                    {heard ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />} {heard ? "On" : "Off"}
                  </button>
                </div>
                <p className={SMALL}>Steps, fire, water and the air of the place come from the set, heard from the camera.</p>
                {heard && (
                  <>
                    <Slider label="Effects" value={levels.effects} min={0} max={2} step={0.1} onChange={(effects) => setLevels((l) => ({ ...l, effects }))} />
                    <Slider label="Voices" value={levels.voices} min={0} max={2} step={0.1} onChange={(voices) => setLevels((l) => ({ ...l, voices }))} />
                    {said.map((l) => {
                      const patch = (p: Partial<LabLine>) => film!.lines.map((x) => (x.id === l.id ? { ...x, ...p } : x));
                      return (
                        <div key={l.id} className="space-y-1.5 rounded-md border border-[#34363B] p-2">
                          <textarea aria-label="Spoken words" rows={2} maxLength={400} defaultValue={l.text} onBlur={(e) => e.target.value !== l.text && void saveLines(patch({ text: e.target.value }))} className={FIELD} />
                          <div className="grid grid-cols-2 gap-1.5">
                            <select aria-label="Voice" value={l.speaker} onChange={(e) => void saveLines(patch({ speaker: e.target.value as SpeakerId }))} className={FIELD}>
                              {Object.entries(VOICES).map(([id, name]) => (
                                <option key={id} value={id}>
                                  {name}
                                </option>
                              ))}
                            </select>
                            <select aria-label="Who says it" value={l.who ?? ""} onChange={(e) => void saveLines(patch({ who: e.target.value || undefined }))} className={FIELD}>
                              <option value="">Nobody in the set</option>
                              {people.map((i) => (
                                <option key={i.id} value={i.id}>
                                  {i.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center justify-between">
                            <button type="button" onClick={() => void saveLines(patch({ at: Math.min(8, round(t * seconds)) }))} className={BUTTON}>
                              Starts at {l.at.toFixed(1)} s, set to now
                            </button>
                            <button type="button" aria-label="Remove line" onClick={() => void saveLines(film!.lines.filter((x) => x.id !== l.id))} className={BUTTON}>
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => void saveLines([...film!.lines, { id: `l${Date.now().toString(36)}`, shot: n, at: Math.min(8, round(t * seconds)), speaker: people.length > 0 ? "hero" : "narrator", text: "", ...(people[0] ? { who: people[0].id } : {}) }])}
                      className={BUTTON}
                    >
                      <Plus className="h-3 w-3" /> Spoken line
                    </button>
                    <p className={SMALL}>Lines are spoken by Microsoft&apos;s neural voices, so their words are sent to Microsoft.</p>
                  </>
                )}
              </section>
              <section className="space-y-2 border-t border-[#2A2C31] pt-4">
                <h3 className={HEAD}>Ask a director</h3>
                <select aria-label="Director" value={director} onChange={(e) => { setDirector(e.target.value as DirectorId); setIdeas(null); }} className={FIELD}>
                  {Object.entries(DIRECTORS).map(([id, d]) => (
                    <option key={id} value={id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <p className={SMALL}>{DIRECTORS[director].about}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" disabled={!ready || Boolean(job)} onClick={() => askDirector(director)} className={BUTTON}>
                    Three ideas for this shot
                  </button>
                  <button
                    type="button"
                    disabled={!ready || Boolean(job)}
                    onClick={() => {
                      change("direct", (w) => directFilm(w, director, film!.shots, aspect));
                      setIdeas(null);
                      setT(0);
                      setMode("lens");
                    }}
                    title="Replaces the camera of every shot. Undo brings them back."
                    className={BUTTON}
                  >
                    Direct every shot
                  </button>
                </div>
                {ideas && (
                  <ul className={aspect < 1 ? "grid grid-cols-3 gap-2" : "space-y-2"}>
                    {ideas.map((idea) => (
                      <li key={idea.label}>
                        <button
                          type="button"
                          onClick={() => {
                            changeStaging("idea", () => idea.staging);
                            setMode("lens");
                            setT(0);
                            setPlaying(true);
                          }}
                          className="block w-full overflow-hidden rounded-md border border-[#34363B] text-left hover:border-[#E9704F]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={idea.src} alt="" className="w-full" />
                          <span className="block p-1.5 text-[11px] leading-snug">
                            {idea.label}, {MOVES[idea.staging.camera.move as MoveId].toLowerCase()}
                          </span>
                        </button>
                        {idea.problems[0] && <p className="mt-0.5 text-[11px] text-[#E5C77A]">{idea.problems[0].text}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
