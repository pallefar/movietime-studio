"use client";

import { useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type { LabFilmView, LabShotView, LabTake } from "@/lib/shot-lab";

const FIELD =
  "w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:outline-none";
const PRIMARY =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE3D26] disabled:opacity-40";

const srcOf = (take: LabTake) => `${mediaUrl(take.path)}?v=${Math.round(take.updatedAt)}`;

export function StillStrip({ src, alt, onOpen }: { src: string; alt: string; onOpen: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div className="overflow-x-auto rounded-md bg-[#EFEDE6]">
      {state !== "ready" && (
        <p className="flex items-center gap-1.5 p-3 text-xs text-[#5E5C55]">
          {state === "loading" && <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" />}
          {state === "loading" ? "Taking stills" : "The stills could not be made."}
        </p>
      )}
      <button type="button" onClick={onOpen} disabled={state !== "ready"} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={state === "ready" ? alt : ""} loading="lazy" onLoad={() => setState("ready")} onError={() => setState("failed")} className={`${state === "ready" ? "h-56" : "h-px"} max-w-none`} />
      </button>
    </div>
  );
}

/** The frame that stands for a shot: the one its chosen clip was made from, or else its newest frame. */
function keyFrame(shot: LabShotView): LabTake | null {
  const frames = shot.takes.filter((t) => t.kind === "frame");
  const pick = shot.takes.find((t) => t.file === shot.pick);
  return (
    frames.find((t) => t.file === pick?.record?.source) ??
    frames.find((t) => pick && !pick.record && t.version === pick.version) ??
    [...frames].sort((a, b) => b.updatedAt - a.updatedAt)[0] ??
    null
  );
}

export function CompareFrames({
  film,
  shot,
  working,
  onChoose,
}: {
  film: LabFilmView;
  shot: LabShotView;
  working: string | null;
  onChoose: (file: string) => void;
}) {
  const others = film.shots.filter((s) => s.n !== shot.n && keyFrame(s));
  const [other, setOther] = useState<number | null>(null);
  const beside = others.find((s) => s.n === other) ?? others.find((s) => s.pick) ?? others[0];
  const reference = beside ? keyFrame(beside) : null;
  const newest = shot.takes
    .filter((t) => t.kind === "frame")
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);
  const tile = `${film.height > film.width ? "w-52" : "w-80"} shrink-0`;
  const picture = (take: LabTake, alt: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={srcOf(take)} alt={alt} className="w-full rounded-md bg-[#0B0C0E] object-cover" style={{ aspectRatio: `${film.width} / ${film.height}` }} />
  );
  return (
    <div className="flex gap-3 overflow-x-auto rounded-lg border border-[#E5E2DA] bg-white p-3" role="group" aria-label={`Compare frames of shot ${shot.n}`}>
      {beside && reference && (
        <div className={`${tile} border-r border-[#E5E2DA] pr-3`}>
          {picture(reference, `Frame from shot ${beside.n}`)}
          <select aria-label="Shot to compare with" value={beside.n} onChange={(e) => setOther(Number(e.target.value))} className={`${FIELD} mt-1.5`}>
            {others.map((s) => (
              <option key={s.n} value={s.n}>
                Shot {s.n}, {s.pick ? "from the chosen clip" : "newest frame"}
              </option>
            ))}
          </select>
        </div>
      )}
      {newest.map((t) => (
        <div key={t.file} className={tile}>
          {picture(t, t.version)}
          <button
            type="button"
            aria-pressed={t.file === working}
            onClick={() => onChoose(t.file)}
            className={`mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded border px-1.5 py-1.5 text-xs font-medium ${
              t.file === working ? "border-[#C84B31] bg-[#C84B31] text-white" : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
            }`}
          >
            {t.file === working && <Check className="h-3 w-3" />} {t.file === working ? "Working frame" : "Work on this"}
          </button>
        </div>
      ))}
    </div>
  );
}

/** What to look for in a layout. Each one became a mistake in a finished clip at least once. */
export const LAYOUT_CHECKS = [
  "Nothing important overlaps: limbs, blades and faces are clear of each other.",
  "Swords and other thin props are side-on to the camera and thick enough to see. Very thin ones vanish in the clip.",
  "It shows only what the finished shot needs. A spare horn, or a snout where a limb could be, gets painted as one.",
  "Colours are close to the finished shot, because the paint and the video models copy them. A dark blade turns into plastic, and a mouth needs a dark inside.",
  "Shapes are the real ones: short hooked claws and a tapered blade, not straight spikes and flat boards.",
  "Hands and blades don't cross the chest, or the armour changes.",
  "Walking feet stay planted, and the camera moves less than half as far as the walker.",
];

/** The painted frame laid over the first picture of the 3D layout, to see where the two disagree. */
export function LayoutOverlay({ film, shot, take, layout }: { film: LabFilmView; shot: LabShotView; take: LabTake; layout: string }) {
  const [paint, setPaint] = useState(50);
  return (
    <div className="flex flex-wrap gap-4 rounded-lg border border-[#E5E2DA] bg-white p-3" role="group" aria-label={`Painting over the 3D layout of shot ${shot.n}`}>
      <div
        className={`relative overflow-hidden rounded-md bg-[#0B0C0E] ${film.height > film.width ? "w-72" : "w-full max-w-xl"}`}
        style={{ aspectRatio: `${film.width} / ${film.height}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={layout} alt="3D layout" className="h-full w-full object-cover" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={srcOf(take)} alt="Painted frame" className="absolute inset-0 h-full w-full object-cover" style={{ opacity: paint / 100 }} />
      </div>
      <div className="min-w-[220px] flex-1 space-y-2.5 text-xs text-[#5E5C55]">
        <label className="flex items-center gap-2">
          Layout
          <input
            type="range"
            min={0}
            max={100}
            value={paint}
            aria-label="How much of the painting to show"
            onChange={(e) => setPaint(Number(e.target.value))}
            className="w-40 accent-[#C84B31]"
          />
          Painting
        </label>
        <p>Heads, limbs and props should sit in the same place in both, with similar colours. Where they differ, the clip can show both.</p>
      </div>
    </div>
  );
}

const WHOLE = { x: 0, y: 0, w: 1, h: 1 };

/** Cuts a character or an object out of a good frame, so other shots can be matched to it. */
export function ReferenceMaker({
  film,
  take,
  onSave,
}: {
  film: LabFilmView;
  take: LabTake;
  onSave: (reference: { name: string; apply: string; box: typeof WHOLE }) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [apply, setApply] = useState("");
  const [box, setBox] = useState(WHOLE);
  const [busy, setBusy] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const share = (v: number) => Math.min(1, Math.max(0, v));
    return { x: share((e.clientX - r.left) / r.width), y: share((e.clientY - r.top) / r.height) };
  };
  const end = () => {
    from.current = null;
    // A click without a drag means the whole picture.
    setBox((b) => (b.w < 0.05 || b.h < 0.05 ? WHOLE : b));
  };
  const pct = (v: number) => `${v * 100}%`;
  return (
    <form
      className="flex flex-wrap gap-4 rounded-lg border border-[#E5E2DA] bg-white p-3"
      aria-label="Make a reference from this frame"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave({ name, apply, box });
        setBusy(false);
      }}
    >
      <div
        className={`relative cursor-crosshair touch-none select-none overflow-hidden rounded-md ${film.height > film.width ? "w-60" : "w-full max-w-md"}`}
        style={{ aspectRatio: `${film.width} / ${film.height}` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = at(e);
          setBox({ ...from.current, w: 0, h: 0 });
        }}
        onPointerMove={(e) => {
          const a = from.current;
          if (!a) return;
          const b = at(e);
          setBox({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={srcOf(take)} alt="Frame to cut the reference from" draggable={false} className="h-full w-full object-cover" />
        <div
          className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
          style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
        />
      </div>
      <div className="min-w-[220px] flex-1 space-y-2.5">
        <p className="text-xs text-[#5E5C55]">Drag a box around the character or object, then use it as a sheet in other shots.</p>
        <label className="block text-[11px] font-semibold text-[#5E5C55]">
          Name
          <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Dragon" className={`${FIELD} mt-1 font-normal`} />
        </label>
        <label className="block text-[11px] font-semibold text-[#5E5C55]">
          What to match
          <input
            required
            maxLength={600}
            value={apply}
            onChange={(e) => setApply(e.target.value)}
            placeholder="the dragon's golden scales, horns and head shape"
            className={`${FIELD} mt-1 font-normal`}
          />
        </label>
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy && <Loader2 className="h-3 w-3 animate-spin" />} Save the reference
        </button>
      </div>
    </form>
  );
}
