"use client";

import type { ModelViewerElement } from "@google/model-viewer";
import { createElement, useEffect, useRef, useState } from "react";
import { Camera, Clapperboard } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import { BUTTON, FIELD, LABEL } from "./TrendLabParts";

const FPS = 24;
const TURN_SECONDS = 6;
const MAX_SECONDS = 8;
const BACKDROP = "#8C8C88";

/** Runs the camera to an angle around the character, at once. */
async function look(el: ModelViewerElement, degrees: number): Promise<void> {
  el.cameraOrbit = `${degrees}deg 85deg 105%`;
  await el.updateComplete;
  el.jumpCameraToGoal();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

/** Lets the viewer draw at an exact size, behind the page, whatever size it has on the screen. */
async function atSize<T>(el: ModelViewerElement, width: number, height: number, work: (shoot: (type: string) => Promise<Blob>) => Promise<T>): Promise<T> {
  const before = el.style.cssText;
  el.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;z-index:-1`;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d")!;
  try {
    await new Promise((r) => setTimeout(r, 300));
    return await work(async (type) => {
      const picture = await createImageBitmap(await el.toBlob({ mimeType: "image/png" }));
      pen.fillStyle = BACKDROP;
      pen.fillRect(0, 0, width, height);
      pen.drawImage(picture, 0, 0, width, height);
      picture.close();
      return new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), type, 0.92));
    });
  } finally {
    el.style.cssText = before;
  }
}

/** One 3D character to look at from all sides, and to take pictures and short clips of. */
export function ModelStage({
  src,
  name,
  vertical,
  castNames,
  onReference,
  onClip,
}: {
  src: string;
  name: string;
  /** Clips get the shape of the project. */
  vertical: boolean;
  castNames: Array<{ id: string; name: string }>;
  onReference: (castId: string, pictures: Record<string, Blob>) => Promise<boolean>;
  onClip: (label: string, frames: Blob[]) => Promise<boolean>;
}) {
  const view = useRef<ModelViewerElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [doing, setDoing] = useState<string | null>(null);
  const [castId, setCastId] = useState("");

  useEffect(() => {
    let gone = false;
    void import("@google/model-viewer").then(
      () => !gone && setLoaded(true),
      () => !gone && setFailed(true)
    );
    return () => {
      gone = true;
    };
  }, []);
  useEffect(() => {
    const el = view.current;
    if (!el || !loaded) return;
    const bad = () => setFailed(true);
    el.addEventListener("error", bad);
    return () => el.removeEventListener("error", bad);
  }, [loaded]);

  const facing = () => ((view.current!.getCameraOrbit().theta * 180) / Math.PI) % 360;

  /** Front, three-quarter and side, counted from the side the person turned to the camera. */
  const pictures = async () => {
    const el = view.current!;
    const front = facing();
    const taken: Record<string, Blob> = {};
    await atSize(el, 1024, 1024, async (shoot) => {
      for (const [key, turn] of [["fullBody", 0], ["threeQuarter", 40], ["profile", 90]] as const) {
        await look(el, front + turn);
        taken[key] = await shoot("image/png");
      }
    });
    await look(el, front);
    return taken;
  };

  const save = (blob: Blob, file: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  /** Draws every frame by itself, so the clip is smooth however slow the computer is. */
  const film = async (turning: boolean) => {
    const el = view.current!;
    const front = facing();
    const loop = el.duration || 0;
    const seconds = turning ? TURN_SECONDS : Math.min(MAX_SECONDS, loop * Math.max(1, Math.round(4 / Math.max(loop, 0.1))));
    const count = Math.max(2, Math.round(seconds * FPS));
    const frames: Blob[] = [];
    el.pause();
    try {
      await atSize(el, vertical ? 576 : 1024, vertical ? 1024 : 576, async (shoot) => {
        for (let i = 0; i < count; i++) {
          if (i % FPS === 0) setDoing(`Drawing second ${i / FPS + 1} of ${Math.ceil(count / FPS)}`);
          if (loop) el.currentTime = (i / FPS) % loop;
          if (turning || i === 0) await look(el, front + (turning ? (i / count) * 360 : 0));
          else await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          frames.push(await shoot("image/jpeg"));
        }
      });
    } finally {
      await look(el, front);
      if (loop) void el.play();
    }
    setDoing("Saving the clip");
    await onClip(turning ? "Turning around" : "Movement", frames);
  };

  const act = (label: string, work: () => Promise<unknown>) => async () => {
    setDoing(label);
    try {
      await work();
    } catch {
      setFailed(true);
    } finally {
      setDoing(null);
    }
  };

  const ready = loaded && !doing;
  return (
    <div className="space-y-3">
      <div className="h-[28rem] overflow-hidden rounded-md" style={{ background: BACKDROP }}>
        {loaded &&
          createElement("model-viewer", {
            ref: view,
            key: src,
            src: mediaUrl(src),
            alt: `3D model of ${name}`,
            "camera-controls": "",
            "camera-orbit": "90deg 85deg 105%",
            "interaction-prompt": "none",
            "shadow-intensity": "0.6",
            autoplay: true,
            style: { width: "100%", height: "100%" },
          })}
      </div>
      {failed && <p className="text-xs text-[#9E2A1C]">The model could not be shown or drawn in this browser.</p>}
      <p className="text-[11px] text-[#5E5C55]">Drag to turn the character until it faces you. Pictures and clips start from that side.</p>
      <div className="flex flex-wrap items-end gap-2">
        <button type="button" disabled={!ready} onClick={act("Taking a picture", async () => save(await view.current!.toBlob({ mimeType: "image/png" }), `${name}.png`))} className={BUTTON}>
          <Camera className="h-3 w-3" /> Save this view
        </button>
        <button type="button" disabled={!ready} onClick={act("Drawing the clip", () => film(true))} className={BUTTON}>
          <Clapperboard className="h-3 w-3" /> Film a full turn
        </button>
        <button type="button" disabled={!ready || !/\/move-/.test(src)} onClick={act("Drawing the clip", () => film(false))} className={BUTTON}>
          <Clapperboard className="h-3 w-3" /> Film the movement
        </button>
        {doing && (
          <span role="status" className="text-xs text-[#5E5C55]">
            {doing}
          </span>
        )}
      </div>
      {castNames.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className={`${LABEL} w-56`}>
            Use as reference pictures for
            <select value={castId} onChange={(e) => setCastId(e.target.value)} className={`${FIELD} mt-1 font-normal`}>
              <option value="">Choose from the cast</option>
              {castNames.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={!ready || !castId} onClick={act("Taking the pictures", async () => (await onReference(castId, await pictures())) && setCastId(""))} className={BUTTON}>
            Take front, angled and side pictures
          </button>
          <span className="text-[11px] text-[#5E5C55]">Replaces that person&apos;s pictures from those three sides.</span>
        </div>
      )}
    </div>
  );
}
