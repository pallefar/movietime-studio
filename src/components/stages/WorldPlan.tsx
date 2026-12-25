"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { atSea, landscape } from "@/lib/world/around";
import { actAt, cameraAt, markOf, placeAt, routeOf, setKey, verticalFov } from "@/lib/world/camera";
import type { Mark, ShotCamera, ShotStaging, V3, World, WorldItem } from "@/lib/world/types";

type Drag =
  | { what: "pan"; x: number; y: number; cx: number; cz: number }
  | { what: "item"; id: string; dx: number; dz: number }
  | { what: "mark"; id: string; stop: number; dx: number; dz: number }
  | { what: "key" | "target"; t: number; dx: number; dz: number };

const round = (n: number) => Math.round(n * 100) / 100;
const FILL: Partial<Record<WorldItem["kind"], string>> = { water: "#1D3A47", tree: "#26351F", hills: "#26231E", fire: "#8A3A1A" };

/** The set from above. People, the points on their way and the camera can all be dragged. */
export function WorldPlan({
  world, staging, t, seconds, aspect, picked, onPick, onItem, onMark, onCamera, onMoment,
}: {
  world: World;
  staging: ShotStaging;
  t: number;
  seconds: number;
  aspect: number;
  picked: string | null;
  onPick: (id: string | null) => void;
  onItem: (id: string, at: V3) => void;
  onMark: (id: string, patch: Partial<Mark>) => void;
  onCamera: (camera: ShotCamera) => void;
  onMoment: (t: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState(() => {
    const pose = cameraAt(world, staging, 0, seconds);
    const far = Math.hypot(pose.target[0] - pose.position[0], pose.target[2] - pose.position[2]);
    return { x: (pose.position[0] + pose.target[0]) / 2, z: (pose.position[2] + pose.target[2]) / 2, wide: Math.min(60, Math.max(14, far * 3)) };
  });
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) }));
    watch.observe(el);
    // React listens to the wheel without the right to stop the page from scrolling.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => ({ ...v, wide: Math.min(400, Math.max(4, v.wide * Math.exp(e.deltaY * 0.0014))) }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      watch.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  const m = view.wide / Math.min(size.w, size.h);
  const [w, h] = [size.w * m, size.h * m];
  const spots = useMemo(() => landscape(world), [world]);
  const path = useMemo(() => Array.from({ length: 41 }, (_, i) => cameraAt(world, staging, i / 40, seconds)), [world, staging, seconds]);
  const now = cameraAt(world, staging, t, seconds);
  const cam = staging.camera;

  const where = (e: React.PointerEvent | PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [view.x - w / 2 + ((e.clientX - r.left) / r.width) * w, view.z - h / 2 + ((e.clientY - r.top) / r.height) * h];
  };
  const grab = (e: React.PointerEvent, next: Drag) => {
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    drag.current = next;
  };
  const from = (e: React.PointerEvent, at: V3) => {
    const [x, z] = where(e);
    return { dx: at[0] - x, dz: at[2] - z };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.what === "pan") return setView((v) => ({ ...v, x: d.cx - (e.clientX - d.x) * m, z: d.cz - (e.clientY - d.y) * m }));
    const [px, pz] = where(e);
    const to = (old: V3): V3 => [round(px + d.dx), old[1], round(pz + d.dz)];
    if (d.what === "item") {
      const item = world.items.find((i) => i.id === d.id);
      if (item) onItem(d.id, to(item.at));
    } else if (d.what === "mark") {
      const item = world.items.find((i) => i.id === d.id);
      if (!item) return;
      const mark = markOf(item, staging);
      const stops = routeOf(mark);
      const next = to(stops[d.stop]);
      const still = stops.length === 2 && Math.hypot(mark.to[0] - mark.from[0], mark.to[2] - mark.from[2]) < 0.05;
      if (still) onMark(d.id, { from: next, to: next });
      else if (d.stop === 0) onMark(d.id, { from: next });
      else if (d.stop === stops.length - 1) onMark(d.id, { to: next });
      else onMark(d.id, { via: mark.via!.map((p, i) => (i === d.stop - 1 ? next : p)) });
    } else {
      const pose = cameraAt(world, staging, d.t, seconds);
      onCamera(setKey(world, staging, d.t, { ...pose, ...(d.what === "key" ? { position: to(pose.position) } : { target: to(pose.target) }) }));
    }
  };

  const line = (points: V3[]) => points.map((p) => `${p[0]},${p[2]}`).join(" ");
  const half = Math.atan(Math.tan((verticalFov(now.lens, aspect) * Math.PI) / 360) * aspect);
  const look = Math.atan2(now.target[0] - now.position[0], now.target[2] - now.position[2]);
  const reach = Math.max(3, Math.hypot(now.target[0] - now.position[0], now.target[2] - now.position[2]) * 1.5);
  const edge = (a: number) => `${now.position[0] + Math.sin(a) * reach},${now.position[2] + Math.cos(a) * reach}`;
  const text = { fontSize: 11 * m, fill: "#F2F0EA", style: { userSelect: "none" as const } };
  const people = world.items.filter((i) => i.kind === "figure" || i.kind === "model");
  const things = world.items.filter((i) => i.kind !== "figure" && i.kind !== "model");

  return (
    <svg
      ref={svg}
      role="application"
      aria-label="The set from above. Drag people, the points on their way and the camera."
      viewBox={`${view.x - w / 2} ${view.z - h / 2} ${w} ${h}`}
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full touch-none bg-[#15171A]"
      onPointerDown={(e) => {
        onPick(null);
        grab(e, { what: "pan", x: e.clientX, y: e.clientY, cx: view.x, cz: view.z });
      }}
      onPointerMove={move}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <defs>
        <pattern id="plan-metres" width={view.wide > 45 ? 5 : 1} height={view.wide > 45 ? 5 : 1} patternUnits="userSpaceOnUse">
          <path d="M100 0H0V100" fill="none" stroke="#24272C" strokeWidth={m} />
        </pattern>
      </defs>
      <rect x={view.x - w / 2} y={view.z - h / 2} width={w} height={h} fill="url(#plan-metres)" />
      {world.around === "sea" && (
        <polygon fill="#1D3A47" points={[...Array.from({ length: 61 }, (_, i) => -300 + i * 10).map((x) => { let z = 40; while (!atSea("sea", x, z)) z -= 0.5; return `${x},${z}`; }), "300,-400", "-300,-400"].join(" ")} />
      )}
      {spots.map((s, i) =>
        s.kind === "house" || s.kind === "tower" ? (
          <rect key={i} x={-s.size[0] / 2} y={-s.size[2] / 2} width={s.size[0]} height={s.size[2]} fill="#24262B" transform={`translate(${s.at[0]} ${s.at[2]}) rotate(${-s.yaw})`} />
        ) : (
          <circle key={i} cx={s.at[0]} cy={s.at[2]} r={s.size[0] / 2} fill={s.kind === "boulder" ? "#2C2B2A" : "#1D271A"} />
        )
      )}
      {things.map((i) => {
        const at = placeAt(markOf(i, staging), t).at;
        const round_ = i.kind === "tree" || i.kind === "column" || i.kind === "fire" || i.kind === "rock";
        const shape = { fill: FILL[i.kind] ?? "#3A3C42", stroke: picked === i.id ? "#E9704F" : "#5A5D65", strokeWidth: (picked === i.id ? 2.5 : 1) * m };
        return (
          <g
            key={i.id}
            transform={`translate(${at[0]} ${at[2]}) rotate(${-i.yaw})`}
            className="cursor-move"
            onPointerDown={(e) => {
              // Water and hills fill the plan, so they only move once they are chosen in the list.
              if ((i.kind === "water" || i.kind === "hills") && picked !== i.id) return;
              onPick(i.id);
              grab(e, { what: "item", id: i.id, ...from(e, i.at) });
            }}
          >
            <title>{i.name}</title>
            {round_ ? <ellipse rx={i.size[0] / 2} ry={i.size[2] / 2} {...shape} /> : <rect x={-i.size[0] / 2} y={-i.size[2] / 2} width={i.size[0]} height={i.size[2]} {...shape} />}
          </g>
        );
      })}

      <polygon points={`${now.position[0]},${now.position[2]} ${edge(look - half)} ${edge(look + half)}`} fill="#E9704F" opacity={0.13} pointerEvents="none" />
      <polyline points={line(path.map((p) => p.position))} fill="none" stroke="#E9704F" strokeWidth={2 * m} pointerEvents="none" />
      {cam.keys.map((k, n) => {
        const p = cameraAt(world, staging, k.t, seconds);
        const here = Math.abs(k.t - t) < 0.03;
        return (
          <g key={k.t}>
            {(here || cam.keys.length === 1) && (
              <>
                <line x1={p.position[0]} y1={p.position[2]} x2={p.target[0]} y2={p.target[2]} stroke="#E9704F" strokeWidth={m} strokeDasharray={`${4 * m} ${4 * m}`} pointerEvents="none" />
                <circle cx={p.target[0]} cy={p.target[2]} r={6 * m} fill="#15171A" stroke="#E9704F" strokeWidth={2 * m} className="cursor-move" onPointerDown={(e) => grab(e, { what: "target", t: k.t, ...from(e, p.target) })}>
                  <title>What the camera looks at</title>
                </circle>
              </>
            )}
            <rect
              x={p.position[0] - 7 * m}
              y={p.position[2] - 7 * m}
              width={14 * m}
              height={14 * m}
              rx={2 * m}
              fill={here ? "#E9704F" : "#7A3B2A"}
              stroke="#F2F0EA"
              strokeWidth={m}
              className="cursor-move"
              onPointerDown={(e) => {
                onMoment(k.t);
                grab(e, { what: "key", t: k.t, ...from(e, p.position) });
              }}
            >
              <title>{`Camera key ${n + 1}, at ${(k.t * seconds).toFixed(1)} s`}</title>
            </rect>
            <text x={p.position[0] + 11 * m} y={p.position[2] + 4 * m} {...text} pointerEvents="none">
              {cam.keys.length > 1 ? `Camera ${n + 1}` : "Camera"}
            </text>
          </g>
        );
      })}

      {people.map((i) => {
        const mark = markOf(i, staging);
        const stops = routeOf(mark);
        const moving = Math.hypot(mark.to[0] - mark.from[0], mark.to[2] - mark.from[2]) > 0.05 || stops.length > 2;
        const act = actAt(world, staging, i, t, seconds);
        const color = picked === i.id ? "#7CC4FF" : "#4C86B4";
        const a = (act.yaw * Math.PI) / 180;
        return (
          <g key={i.id}>
            {moving && (
              <>
                <polyline points={line(Array.from({ length: 49 }, (_, k) => placeAt({ ...mark, start: 0, end: 1 }, k / 48).at))} fill="none" stroke={color} strokeWidth={2 * m} pointerEvents="none" />
                {stops.map((p, k) => (
                  <circle
                    key={k}
                    cx={p[0]}
                    cy={p[2]}
                    r={(k === 0 || k === stops.length - 1 ? 6 : 5) * m}
                    fill={k === stops.length - 1 ? color : "#15171A"}
                    stroke={color}
                    strokeWidth={2 * m}
                    className="cursor-move"
                    onPointerDown={(e) => {
                      onPick(i.id);
                      grab(e, { what: "mark", id: i.id, stop: k, ...from(e, p) });
                    }}
                    onDoubleClick={() => k > 0 && k < stops.length - 1 && onMark(i.id, { via: mark.via!.filter((_, j) => j !== k - 1) })}
                  >
                    <title>{k === 0 ? `${i.name} starts here` : k === stops.length - 1 ? `${i.name} ends here` : "On the way. Double-click to remove."}</title>
                  </circle>
                ))}
              </>
            )}
            <g
              className="cursor-move"
              onPointerDown={(e) => {
                onPick(i.id);
                // Someone on the move is dragged by the ends of the way, so the body only chooses them.
                if (moving) e.stopPropagation();
                else grab(e, { what: "mark", id: i.id, stop: 0, ...from(e, mark.from) });
              }}
            >
              <title>{i.name}</title>
              <circle cx={act.at[0]} cy={act.at[2]} r={Math.max(0.28, 8 * m)} fill={color} stroke="#F2F0EA" strokeWidth={m} />
              <line x1={act.at[0]} y1={act.at[2]} x2={act.at[0] + Math.sin(a) * Math.max(0.5, 15 * m)} y2={act.at[2] + Math.cos(a) * Math.max(0.5, 15 * m)} stroke="#F2F0EA" strokeWidth={2 * m} />
            </g>
            <text x={act.at[0] + Math.max(0.35, 12 * m)} y={act.at[2] - 8 * m} {...text} pointerEvents="none">
              {i.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
