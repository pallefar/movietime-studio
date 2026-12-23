"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type { ProductionBoard } from "@/lib/production-board";
import type { Scene, Shot } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  episodeId: string;
  episodeTitle: string;
  scenes: Scene[];
  shots: Shot[];
  initialShotId?: string | null;
  onPatchShot: (shot: Shot) => Promise<void>;
  onOpenShotInspector?: (shotId: string) => void;
}

export function DirectorDailiesModal({
  open,
  onClose,
  projectId,
  episodeId,
  episodeTitle,
  scenes,
  shots,
  initialShotId,
  onPatchShot,
  onOpenShotInspector,
}: Props) {
  const orderedShots = useMemo(
    () => [...shots].sort((a, b) => a.shotNumber - b.shotNumber),
    [shots]
  );

  const [idx, setIdx] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [retakePanelOpen, setRetakePanelOpen] = useState(false);
  const [retakeNote, setRetakeNote] = useState("");
  const [approvedIds, setApprovedIds] = useState<Set<string>>(() => new Set());
  const [retakeIds, setRetakeIds] = useState<Set<string>>(() => new Set());
  const [saveError, setSaveError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!open || orderedShots.length === 0) return;
    if (initialShotId) {
      const found = orderedShots.findIndex((s) => s.id === initialShotId);
      if (found >= 0) {
        setIdx(found);
        return;
      }
    }
    const firstReady = orderedShots.findIndex((s) => s.videoPath || s.proxyPath);
    setIdx(firstReady >= 0 ? firstReady : 0);
  }, [open, initialShotId, orderedShots]);

  const boardUrl = `/api/projects/${projectId}/production-board`;

  useEffect(() => {
    if (!open || !episodeId) return;
    let cancelled = false;
    setSaveError(null);
    fetch(`${boardUrl}?episodeId=${encodeURIComponent(episodeId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((board: ProductionBoard) => {
        if (cancelled) return;
        const judged = board.scenes.flatMap((s) => s.shots);
        setApprovedIds(new Set(judged.filter((s) => s.review === "approved").map((s) => s.id)));
        setRetakeIds(new Set(judged.filter((s) => s.review === "retake").map((s) => s.id)));
      })
      .catch(() => {
        if (!cancelled) setSaveError("Earlier approvals could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, episodeId, boardUrl]);

  const saveVerdict = useCallback(
    async (shotId: string, verdict: "approved" | "retake", note = ""): Promise<boolean> => {
      setSaveError(null);
      try {
        const res = await fetch(boardUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review", shotId, verdict, note }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      } catch (err) {
        setSaveError((err instanceof Error && err.message) || "The verdict could not be saved. Try again.");
        return false;
      }
      const withShot = (prev: Set<string>) => new Set(prev).add(shotId);
      const withoutShot = (prev: Set<string>) => new Set([...prev].filter((id) => id !== shotId));
      setApprovedIds(verdict === "approved" ? withShot : withoutShot);
      setRetakeIds(verdict === "retake" ? withShot : withoutShot);
      return true;
    },
    [boardUrl]
  );

  const safeIdx = Math.min(idx, Math.max(0, orderedShots.length - 1));
  const currentShot = orderedShots[safeIdx];
  const currentScene = currentShot
    ? scenes.find((sc) => sc.id === currentShot.sceneId)
    : undefined;

  const goPrev = useCallback(() => {
    setRetakePanelOpen(false);
    setIdx((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setRetakePanelOpen(false);
    setIdx((prev) => Math.min(orderedShots.length - 1, prev + 1));
  }, [orderedShots.length]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }, []);

  const markApprovedAndNext = useCallback(async () => {
    if (!currentShot) return;
    if (!(await saveVerdict(currentShot.id, "approved"))) return;
    if (currentShot.status !== "ready" || currentShot.error) {
      await onPatchShot({ ...currentShot, status: "ready", error: undefined });
    }
    if (safeIdx < orderedShots.length - 1) {
      goNext();
    }
  }, [currentShot, onPatchShot, saveVerdict, safeIdx, orderedShots.length, goNext]);

  const setQuickMotionIntensity = useCallback(
    async (intensity: number) => {
      if (!currentShot) return;
      const mc = currentShot.motionControl || {
        cameraPath: "Slow Push-In",
        motionIntensity: 4,
        subjectAction: "Subtle Breathing & Gaze",
        lensFocalMm: 50,
        fps: 24,
        seedLock: true,
        lipSyncMode: "narrator_offscreen",
      };
      await onPatchShot({
        ...currentShot,
        motionControl: { ...mc, motionIntensity: intensity },
      });
    },
    [currentShot, onPatchShot]
  );

  const flagShotRetake = useCallback(async () => {
    if (!currentShot) return;
    if (!(await saveVerdict(currentShot.id, "retake", retakeNote))) return;
    await onPatchShot({
      ...currentShot,
      status: "pending",
      error: retakeNote.trim() || "Flagged for retake in Director Dailies",
    });
    setRetakePanelOpen(false);
    setRetakeNote("");
    if (safeIdx < orderedShots.length - 1) goNext();
  }, [currentShot, retakeNote, onPatchShot, saveVerdict, safeIdx, orderedShots.length, goNext]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "j" || e.key === "J" || e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "l" || e.key === "L" || e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        markApprovedAndNext();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setRetakePanelOpen((v) => !v);
      } else if (["1", "2", "3", "4", "5"].includes(e.key)) {
        e.preventDefault();
        setQuickMotionIntensity(Number(e.key) * 2);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, togglePlay, goPrev, goNext, markApprovedAndNext, setQuickMotionIntensity]);

  if (!open || !currentShot) return null;

  const mediaPath = currentShot.proxyPath || currentShot.videoPath || currentShot.storyboardImagePath;
  const isVideo = Boolean(currentShot.proxyPath || currentShot.videoPath);
  const mc = currentShot.motionControl;
  const reviewedApprovedCount = approvedIds.size;
  const readyTotal = orderedShots.filter((s) => s.status === "ready").length;
  const flaggedCount = retakeIds.size;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#080A0F]/95 text-[#F4F2EC] backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="mx-auto flex h-full w-full max-w-[1360px] flex-col p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Theater Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2BE78]/40 bg-[#E2BE78]/15 text-[#E2BE78]">
              <Film className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Director Dailies Screening · {episodeTitle}
              </h2>
              <p className="font-mono text-[11px] text-[#9CA3B2]">
                Shot {safeIdx + 1}/{orderedShots.length} · Approved {reviewedApprovedCount} · Ready {readyTotal} · Flagged {flaggedCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px]">
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
                className="accent-[#E2BE78]"
              />
              Auto-Advance
            </label>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/15 bg-white/5 p-1.5 text-[#9CA3B2] hover:text-white"
              title="Close (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Screening Stage */}
        <div className="relative my-4 flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
          <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black">
            {mediaPath ? (
              isVideo ? (
                <video
                  key={currentShot.id}
                  ref={videoRef}
                  src={mediaUrl(mediaPath)}
                  controls
                  autoPlay
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => {
                    if (autoAdvance && safeIdx < orderedShots.length - 1) goNext();
                  }}
                  className="max-h-full w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(mediaPath)}
                  alt={`Shot ${currentShot.shotNumber}`}
                  className="max-h-full w-full object-contain"
                />
              )
            ) : (
              <div className="text-xs text-[#687082]">No rendered video yet for Shot {currentShot.shotNumber}</div>
            )}

            {/* Top HUD Overlay */}
            <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
              <span className="rounded bg-black/80 px-2.5 py-1 font-mono text-xs font-semibold text-[#E2BE78] border border-[#E2BE78]/30">
                SCENE {currentScene?.sceneNumber || "?"} · SHOT {currentShot.shotNumber} · {currentShot.durationSec}s
              </span>
              <span className="rounded bg-black/80 px-2 py-1 font-mono text-[11px] text-white/90 border border-white/10">
                {mc?.lensFocalMm || 50}mm · {mc?.cameraPath || currentShot.cameraMove} · Motion {mc?.motionIntensity || 4}/10
              </span>
              {approvedIds.has(currentShot.id) && (
                <span className="rounded bg-emerald-500/90 px-2 py-1 text-[11px] font-semibold text-black">
                  APPROVED
                </span>
              )}
              {retakeIds.has(currentShot.id) && (
                <span className="rounded bg-red-500/90 px-2 py-1 text-[11px] font-semibold text-white">
                  RETAKE FLAGGED
                </span>
              )}
            </div>
          </div>

          {/* Right Side Shot Brief & Retake Panel */}
          <div className="flex w-full shrink-0 flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#12151E] p-4 lg:w-[360px]">
            <div className="space-y-3 overflow-y-auto">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#E2BE78]">
                  {currentScene?.heading || `Scene ${currentScene?.sceneNumber || ""}`}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#E5E2DA]">
                  {currentShot.actionPrompt}
                </p>
              </div>

              {currentShot.dialogue.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/30 p-3 text-xs">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3B2]">
                    Locked Dialogue ({currentShot.dialogue.length} line{currentShot.dialogue.length > 1 ? "s" : ""})
                  </div>
                  {currentShot.dialogue.map((d) => (
                    <div key={d.id} className="leading-snug">
                      <span className="font-semibold text-[#E2BE78]">{d.characterName}:</span>{" "}
                      <span className="text-white/90">&ldquo;{d.text}&rdquo;</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick Motion Intensity */}
              <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] text-[#9CA3B2]">
                  <span>Motion Intensity (Keys 1–5)</span>
                  <span className="font-mono text-[#E2BE78]">{mc?.motionIntensity || 4}/10</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 4, 6, 8, 10].map((v, i) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setQuickMotionIntensity(v)}
                      className={`rounded py-1 font-mono text-[11px] transition ${
                        (mc?.motionIntensity || 4) === v
                          ? "bg-[#E2BE78] font-bold text-black"
                          : "border border-white/10 bg-white/5 text-[#9CA3B2] hover:text-white"
                      }`}
                    >
                      [{i + 1}] {v}
                    </button>
                  ))}
                </div>
              </div>

              {retakePanelOpen && (
                <div className="space-y-2 rounded-lg border border-[#E05A3F]/50 bg-[#E05A3F]/10 p-3">
                  <div className="text-xs font-semibold text-[#F87171]">
                    Flag Shot for Retake (Key R)
                  </div>
                  <input
                    value={retakeNote}
                    onChange={(e) => setRetakeNote(e.target.value)}
                    placeholder="Optional note (e.g., morphing hand on Beat 2)..."
                    className="w-full rounded border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={flagShotRetake}
                      className="flex-1 rounded bg-[#E05A3F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31]"
                    >
                      Confirm Retake &amp; Next
                    </button>
                    {onOpenShotInspector && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenShotInspector(currentShot.id);
                        }}
                        className="rounded border border-[#E2BE78]/40 bg-[#E2BE78]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#E2BE78]"
                      >
                        Reroll Beat
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              {saveError && (
                <p role="alert" className="text-xs text-[#F87171]">
                  {saveError}
                </p>
              )}
              {!isVideo && (
                <p className="text-xs text-[#9CA3B2]">This shot has no take yet, so there is nothing to approve.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={markApprovedAndNext}
                  disabled={!isVideo}
                  className="disabled:opacity-40 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve [A]
                </button>
                <button
                  type="button"
                  onClick={() => setRetakePanelOpen((v) => !v)}
                  disabled={!isVideo}
                  className="disabled:opacity-40 flex items-center justify-center gap-1.5 rounded-lg border border-[#E05A3F]/50 bg-[#E05A3F]/15 px-3 py-2 text-xs font-semibold text-[#F87171] hover:bg-[#E05A3F]/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retake [R]
                </button>
              </div>
              {onOpenShotInspector && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShotInspector(currentShot.id);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E2BE78]/30 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[#E2BE78] hover:bg-white/10"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Inspect Beats &amp; 4-Frame Filmstrip
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Scrubber & Keyboard Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={safeIdx === 0}
              className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-white hover:bg-white/10 disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev [J]
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-white hover:bg-white/10"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              Space
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={safeIdx >= orderedShots.length - 1}
              className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-white hover:bg-white/10 disabled:opacity-35"
            >
              Next [L] <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="font-mono text-[11px] text-[#9CA3B2]">
            Hotkeys: Space Play/Pause · J/L Prev/Next · A Approve · R Flag Retake · 1–5 Motion · Esc Close
          </div>
        </div>
      </div>
    </div>
  );
}
