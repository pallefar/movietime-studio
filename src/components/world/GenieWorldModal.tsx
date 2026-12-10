"use client";

import { useEffect, useRef, useState } from "react";
import { GoogleGenAI } from "@google/genai";
import {
  Circle,
  Compass,
  Loader2,
  Send,
  Square,
  Video,
  X,
} from "lucide-react";
import type { LocationAsset, ProjectBundle, Shot } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  location: LocationAsset | null;
  shots: Shot[];
  onTakeSaved: (bundle: ProjectBundle) => void;
}

const KEY_MAP: Record<string, string> = {
  KeyW: "key_w",
  KeyA: "key_a",
  KeyS: "key_s",
  KeyD: "key_d",
  ArrowUp: "arrow_up",
  ArrowDown: "arrow_down",
  ArrowLeft: "arrow_left",
  ArrowRight: "arrow_right",
};

export function GenieWorldModal({
  open,
  onClose,
  projectId,
  location,
  shots,
  onTakeSaved,
}: Props) {
  const [worldPrompt, setWorldPrompt] = useState("");
  const [steerText, setSteerText] = useState("");
  const [selectedShotId, setSelectedShotId] = useState("");
  const [status, setStatus] = useState<
    "idle" | "connecting" | "live" | "stopping" | "error"
  >("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recording, setRecording] = useState(false);
  const [savingTake, setSavingTake] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sessionRef = useRef<any>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (location) {
      setWorldPrompt(
        `${location.name}. ${location.promptDna}. Lighting: ${location.lightingMood}. Cinematic 35mm widescreen world.`
      );
    }
    if (shots[0]?.id) {
      setSelectedShotId((prev) => prev || shots[0].id);
    }
  }, [location, shots]);

  useEffect(() => {
    if (status !== "live") return;
    setElapsedSec(0);
    const id = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [status]);

  const stopWorld = async () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    cleanupRef.current?.();
    cleanupRef.current = null;
    if (sessionRef.current) {
      setStatus("stopping");
      try {
        await sessionRef.current.complete();
      } catch {
        // Ignore close errors
      }
      sessionRef.current = null;
    }
    setStatus("idle");
  };

  useEffect(() => {
    if (!open && sessionRef.current) {
      void stopWorld();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || !location) return null;

  const startWorld = async () => {
    setStatus("connecting");
    setError(null);
    try {
      const resp = await fetch("/api/genie-session", { method: "POST" });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Failed to mint Genie 4 token");

      const clientAi = new GoogleGenAI({
        apiKey: data.authToken,
        apiVersion: "v1beta",
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const interactions = (clientAi as any).interactions;
      const session = await interactions.connect(
        data.interactionId,
        { transport: "webrtc", api_version: "v1beta" },
        { timeout_ms: 30_000 }
      );
      sessionRef.current = session;

      if (videoRef.current && session.transport?.setVideoElement) {
        session.transport.setVideoElement(videoRef.current);
      }

      // Background event loop
      void (async () => {
        try {
          for await (const event of session.receive()) {
            if (event.event_type === "error") {
              setError(String(event.error?.message || "Genie 4 stream error"));
            } else if (event.event_type === "interaction.completed") {
              setStatus("idle");
              break;
            }
          }
        } catch {
          // Stream closed
        }
      })();

      // Mandatory initial world_setup
      await session.send({
        event_type: "world_setup",
        world_prompt: { text: worldPrompt },
      });

      // Wire non-repeating WASD + Arrow controls
      const heldKeys = new Set<string>();
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (e.repeat) return;
        const input = KEY_MAP[e.code];
        if (!input || heldKeys.has(input)) return;
        e.preventDefault();
        heldKeys.add(input);
        void session
          .send({ event_type: "user_action", action: "key_down", input })
          .catch(() => {});
      };
      const onKeyUp = (e: KeyboardEvent) => {
        const input = KEY_MAP[e.code];
        if (!input || !heldKeys.delete(input)) return;
        e.preventDefault();
        void session
          .send({ event_type: "user_action", action: "key_up", input })
          .catch(() => {});
      };
      const releaseAll = () => {
        for (const input of heldKeys) {
          void session
            .send({ event_type: "user_action", action: "key_up", input })
            .catch(() => {});
        }
        heldKeys.clear();
      };

      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", releaseAll);
      cleanupRef.current = () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        window.removeEventListener("blur", releaseAll);
        releaseAll();
      };

      setStatus("live");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect Genie 4");
      setStatus("error");
    }
  };

  const handleSteer = async () => {
    if (!sessionRef.current || !steerText.trim()) return;
    await sessionRef.current.send(steerText.trim());
    setSteerText("");
  };

  const toggleRecordTake = () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    const videoEl = videoRef.current;
    const stream =
      (videoEl?.srcObject as MediaStream | null) ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ((videoEl as any)?.captureStream?.() as MediaStream | undefined);
    if (!stream) {
      setError("No live video stream available to record.");
      return;
    }

    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm",
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      if (blob.size === 0) return;
      setSavingTake(true);
      try {
        const form = new FormData();
        form.append("file", new File([blob], "genie_take.webm", { type: "video/webm" }));
        if (selectedShotId) form.append("shotId", selectedShotId);
        const res = await fetch(`/api/projects/${projectId}/genie-take`, {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to save take");
        if (data.bundle) onTakeSaved(data.bundle);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save take");
      } finally {
        setSavingTake(false);
      }
    };
    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F6] px-6 py-3.5">
          <div className="flex items-center gap-2.5">
            <Compass className="h-4 w-4 text-[#C84B31]" />
            <div>
              <h2 className="text-sm font-semibold text-[#161614]">
                Genie 4 Live World Stage · {location.name}
              </h2>
              <p className="text-[11px] text-[#5E5C55]">
                models/genie-4 · Interactive 16:9 24fps WebRTC world with 48 kHz stereo audio (120s max session)
              </p>
            </div>
          </div>
          <button
            onClick={async () => {
              await stopWorld();
              onClose();
            }}
            className="rounded-md p-1.5 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6">
          {/* World Viewport */}
          <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-[#0B0B0C]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />
            {status !== "live" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 p-6 text-center">
                {status === "connecting" ? (
                  <div className="flex items-center gap-2 text-xs text-white">
                    <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
                    Connecting Genie 4 WebRTC world...
                  </div>
                ) : (
                  <div className="max-w-md space-y-2">
                    <div className="text-sm font-medium text-white">
                      Explore &ldquo;{location.name}&rdquo; in Real Time
                    </div>
                    <p className="text-xs text-neutral-400">
                      Move with <strong>W A S D</strong> + <strong>Arrow Keys</strong>, steer weather or lighting live, and record a camera take straight into your timeline.
                    </p>
                  </div>
                )}
              </div>
            )}

            {status === "live" && (
              <div className="absolute left-3 top-3 flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  GENIE 4 LIVE · {elapsedSec}s / 120s
                </span>
                {recording && (
                  <span className="flex items-center gap-1 rounded bg-[#C84B31] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    <Circle className="h-2.5 w-2.5 fill-current" />
                    REC
                  </span>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-2.5 text-xs text-[#9E2A1C]">
              {error}
            </div>
          )}

          {/* World Setup & Controls */}
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-8">
              <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                World Seed Prompt (sent on world_setup)
              </label>
              <textarea
                rows={2}
                value={worldPrompt}
                onChange={(e) => setWorldPrompt(e.target.value)}
                disabled={status === "live"}
                className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-xs text-[#161614] disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col justify-end gap-2 md:col-span-4">
              {status !== "live" ? (
                <button
                  onClick={startWorld}
                  disabled={status === "connecting"}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#161614] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
                >
                  <Video className="h-3.5 w-3.5" />
                  Launch Genie 4 World
                </button>
              ) : (
                <button
                  onClick={stopWorld}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#C84B31] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#A93B24]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  End Session (Stop Billing)
                </button>
              )}
            </div>
          </div>

          {/* Live Steering & Record Take to Shot */}
          <div className="grid gap-3 border-t border-[#ECE9E2] pt-4 md:grid-cols-12">
            <div className="flex gap-2 md:col-span-7">
              <input
                type="text"
                value={steerText}
                onChange={(e) => setSteerText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSteer()}
                disabled={status !== "live"}
                placeholder="Mid-session steer (e.g. 'fog thickens, golden torchlight flickers')"
                className="flex-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] disabled:opacity-50"
              />
              <button
                onClick={handleSteer}
                disabled={status !== "live" || !steerText.trim()}
                className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-3 py-2 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                Steer
              </button>
            </div>

            <div className="flex items-center gap-2 md:col-span-5">
              <select
                value={selectedShotId}
                onChange={(e) => setSelectedShotId(e.target.value)}
                className="flex-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-2 text-xs text-[#161614]"
              >
                <option value="">Save take to project videos</option>
                {shots.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    Attach to Shot {sh.shotNumber}
                  </option>
                ))}
              </select>
              <button
                onClick={toggleRecordTake}
                disabled={status !== "live" || savingTake}
                className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 ${
                  recording ? "bg-[#C84B31]" : "bg-[#161614]"
                }`}
              >
                <Circle className="h-3 w-3 fill-current" />
                {savingTake ? "Saving..." : recording ? "Stop & Save" : "Record Take"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
