"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Cast,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Film,
  Frame,
  ListVideo,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  TV_GALLERY_PLATES,
  TV_PLAYLIST,
  TvVideoCategory,
  findTvVideoById,
} from "@/lib/tv-catalog";
import { openCastHub } from "@/lib/cast-bridge";

/**
 * 10-Foot Living Room TV Theater & Ambient First Age Art Gallery.
 * Designed for Chromecast, Apple AirPlay, Smart TV browsers, and home projectors:
 *  - Edge-to-edge widescreen cinema player with auto-hiding HUD
 *  - Full D-pad / keyboard remote support (Arrows, F, G, L, H, M, P, N, Esc)
 *  - Marathon Auto-Advance via YouTube IFrame postMessage API
 *  - Museum-grade 13-plate First Age Art Gallery with optional Valinor harp audio
 */
export function TvTheaterClient() {
  const [mode, setMode] = useState<"cinema" | "gallery">("cinema");
  const [videoIndex, setVideoIndex] = useState(0);
  const [plateIndex, setPlateIndex] = useState(0);
  const [plateAutoPlay, setPlateAutoPlay] = useState(true);
  const [plateIntervalSec, setPlateIntervalSec] = useState<12 | 25>(18 as 12 | 25);
  const [marathonAutoNext, setMarathonAutoNext] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerFilter, setDrawerFilter] = useState<"All" | TvVideoCategory>("All");
  const [hudVisible, setHudVisible] = useState(true);
  const [hudLockedHidden, setHudLockedHidden] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [ambientPlaying, setAmbientPlaying] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const harpTimerRef = useRef<number | null>(null);
  const droneNodesRef = useRef<Array<{ osc: OscillatorNode; gain: GainNode }>>([]);

  // Read initial ?v= and ?mode= from URL on client (100% static-export safe)
  useEffect(() => {
    setPlateIntervalSec(12);
    const params = new URLSearchParams(window.location.search);
    const vParam = params.get("v");
    const modeParam = params.get("mode");
    if (vParam) {
      const matched = findTvVideoById(vParam);
      const idx = TV_PLAYLIST.findIndex((item) => item.id === matched.id);
      if (idx >= 0) setVideoIndex(idx);
    }
    if (modeParam === "gallery") {
      setMode("gallery");
    }
  }, []);

  const currentVideo = TV_PLAYLIST[videoIndex] ?? TV_PLAYLIST[0];
  const currentPlate = TV_GALLERY_PLATES[plateIndex] ?? TV_GALLERY_PLATES[0];

  // Keep browser URL synced with currently playing film/mode for effortless sharing/reloading
  useEffect(() => {
    if (typeof window === "undefined") return;
    const nextUrl =
      mode === "gallery"
        ? "/tv?mode=gallery"
        : `/tv?v=${encodeURIComponent(currentVideo.youtubeId)}`;
    window.history.replaceState(null, "", nextUrl);
  }, [mode, currentVideo.youtubeId]);

  const wakeHud = useCallback(() => {
    if (hudLockedHidden) return;
    setHudVisible(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      if (!drawerOpen) setHudVisible(false);
    }, 4200);
  }, [drawerOpen, hudLockedHidden]);

  useEffect(() => {
    wakeHud();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [wakeHud]);

  const goNext = useCallback(() => {
    if (mode === "gallery") {
      setPlateIndex((i) => (i + 1) % TV_GALLERY_PLATES.length);
    } else {
      setVideoIndex((i) => (i + 1) % TV_PLAYLIST.length);
    }
    wakeHud();
  }, [mode, wakeHud]);

  const goPrev = useCallback(() => {
    if (mode === "gallery") {
      setPlateIndex((i) => (i - 1 + TV_GALLERY_PLATES.length) % TV_GALLERY_PLATES.length);
    } else {
      setVideoIndex((i) => (i - 1 + TV_PLAYLIST.length) % TV_PLAYLIST.length);
    }
    wakeHud();
  }, [mode, wakeHud]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (stageRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser may block fullscreen if not initiated by user gesture
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Auto-advance Art Gallery plates
  useEffect(() => {
    if (mode !== "gallery" || !plateAutoPlay) return;
    const ms = plateIntervalSec * 1000;
    const t = window.setInterval(() => {
      setPlateIndex((i) => (i + 1) % TV_GALLERY_PLATES.length);
    }, ms);
    return () => window.clearInterval(t);
  }, [mode, plateAutoPlay, plateIntervalSec]);

  // Listen for YouTube IFrame API end-of-video event to auto-advance marathon
  useEffect(() => {
    if (mode !== "cinema") return;
    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== "string") return;
      if (
        !event.origin.includes("youtube-nocookie.com") &&
        !event.origin.includes("youtube.com")
      ) {
        return;
      }
      try {
        const data = JSON.parse(event.data) as {
          event?: string;
          info?: { playerState?: number };
        };
        if (
          marathonAutoNext &&
          data.event === "infoDelivery" &&
          data.info?.playerState === 0
        ) {
          setVideoIndex((i) => (i + 1) % TV_PLAYLIST.length);
        }
      } catch {
        // ignore non-JSON YouTube messages
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [mode, marathonAutoNext]);

  // Keyboard & TV Remote D-pad bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "arrowright" || key === "n" || key === "mediatracknext") {
        if (!drawerOpen) {
          e.preventDefault();
          goNext();
        }
      } else if (key === "arrowleft" || key === "p" || key === "mediatrackprevious") {
        if (!drawerOpen) {
          e.preventDefault();
          goPrev();
        }
      } else if (key === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === "g") {
        e.preventDefault();
        setMode((m) => (m === "cinema" ? "gallery" : "cinema"));
        wakeHud();
      } else if (key === "l") {
        e.preventDefault();
        setDrawerOpen((v) => !v);
        setHudVisible(true);
      } else if (key === "h") {
        e.preventDefault();
        setHudLockedHidden((prev) => {
          const next = !prev;
          setHudVisible(!next);
          return next;
        });
      } else if (key === "m") {
        e.preventDefault();
        setMarathonAutoNext((v) => !v);
        wakeHud();
      } else if (key === "escape") {
        if (drawerOpen) setDrawerOpen(false);
      } else {
        wakeHud();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, goNext, goPrev, toggleFullscreen, wakeHud]);

  // Built-in Valinor Harp Ambient Audio for Gallery Mode
  const stopGalleryAudio = useCallback(() => {
    if (harpTimerRef.current) {
      window.clearInterval(harpTimerRef.current);
      harpTimerRef.current = null;
    }
    const ctx = audioCtxRef.current;
    for (const d of droneNodesRef.current) {
      try {
        if (ctx) {
          d.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
          d.osc.stop(ctx.currentTime + 0.4);
        } else {
          d.osc.stop();
        }
      } catch {
        // ignore
      }
    }
    droneNodesRef.current = [];
  }, []);

  useEffect(() => {
    if (!ambientPlaying || mode !== "gallery") {
      stopGalleryAudio();
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") ctx.resume().catch(() => null);

    const master = ctx.createGain();
    master.gain.value = 0.085;
    master.connect(ctx.destination);

    const droneFreqs = [73.42, 110.0, 146.83];
    const nodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
    for (const f of droneFreqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(f < 100 ? 0.34 : 0.14, ctx.currentTime + 1.4);
      osc.connect(g);
      g.connect(master);
      osc.start();
      nodes.push({ osc, gain: g });
    }
    droneNodesRef.current = nodes;

    const harpScale = [293.66, 329.63, 349.23, 440.0, 523.25, 587.33, 659.25];
    const pluck = () => {
      if (!audioCtxRef.current) return;
      const c = audioCtxRef.current;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "triangle";
      osc.frequency.value = harpScale[Math.floor(Math.random() * harpScale.length)];
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.045, c.currentTime + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 3.0);
      osc.connect(g);
      g.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 3.1);
    };
    pluck();
    harpTimerRef.current = window.setInterval(pluck, 2800);

    return () => stopGalleryAudio();
  }, [ambientPlaying, mode, stopGalleryAudio]);

  const filteredPlaylist = useMemo(() => {
    if (drawerFilter === "All") return TV_PLAYLIST;
    return TV_PLAYLIST.filter((item) => item.category === drawerFilter);
  }, [drawerFilter]);

  const embedSrc = useMemo(() => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://chroniclesofarda.com";
    return `https://www.youtube-nocookie.com/embed/${currentVideo.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(origin)}`;
  }, [currentVideo.youtubeId]);

  const handleCopyTvLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  // Lock body scroll so /tv behaves as a true chromeless 100vh living-room TV app
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div
      ref={stageRef}
      onMouseMove={wakeHud}
      onTouchStart={wakeHud}
      className="tv-theater-stage fixed inset-0 z-40 flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#050403] text-[#F4ECDD]"
    >
      {/* =====================================================================
          MAIN VIEWPORT — CINEMA PLAYER OR AMBIENT FIRST AGE ART GALLERY
         ===================================================================== */}
      {mode === "cinema" ? (
        <div className="relative flex flex-1 items-center justify-center bg-black">
          <div className="relative h-full w-full">
            <iframe
              ref={iframeRef}
              key={currentVideo.youtubeId}
              src={embedSrc}
              title={`${currentVideo.badge}: ${currentVideo.title}`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              onLoad={() => {
                // Subscribe to YouTube IFrame state events for Marathon Auto-Advance
                try {
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: "listening", id: 1 }),
                    "*"
                  );
                } catch {
                  // ignore
                }
              }}
            />
          </div>
        </div>
      ) : (
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
          <img
            key={currentPlate.id}
            src={currentPlate.image}
            alt={currentPlate.title}
            className="tv-gallery-kenburns absolute inset-0 h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050403]/92 via-transparent to-[#050403]/65" />
          <div className="pointer-events-none absolute inset-4 border border-[#C8A15A]/22" />

          {/* Museum Plaque Caption (Always subtle & readable from the couch) */}
          <div
            className={`pointer-events-none absolute bottom-28 left-8 right-8 z-10 max-w-2xl transition-all duration-700 md:left-14 ${
              hudVisible ? "translate-y-0" : "translate-y-8"
            }`}
          >
            <div className="font-serif-display text-xs uppercase tracking-[0.3em] text-[#E7CA88] drop-shadow">
              {currentPlate.era} · Plate {plateIndex + 1} / {TV_GALLERY_PLATES.length}
            </div>
            <h1 className="font-serif-display mt-2 text-3xl font-semibold text-[#F4ECDD] drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] md:text-5xl">
              {currentPlate.title}
            </h1>
            <p className="font-book mt-3 text-lg italic leading-relaxed text-[#E3D7C3] drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)] md:text-2xl">
              &ldquo;{currentPlate.caption}&rdquo;
            </p>
          </div>
        </div>
      )}

      {/* =====================================================================
          TOP GILDED TV HUD BAR (Auto-hides after 4s idle)
         ===================================================================== */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-b from-[#050403]/95 via-[#050403]/75 to-transparent px-5 pb-10 pt-4 transition-opacity duration-500 md:px-8 ${
          hudVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-3">
          <Link
            href="/"
            className="tv-focus inline-flex items-center gap-1.5 rounded-full border border-[#3A3124] bg-[#0E0C09]/90 px-3.5 py-2 font-serif-display text-[11px] uppercase tracking-[0.16em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Chronicles
          </Link>

          <div className="hidden items-center gap-1 rounded-full border border-[#2C261D] bg-[#0E0C09]/90 p-1 sm:inline-flex">
            <button
              type="button"
              onClick={() => {
                setMode("cinema");
                setAmbientPlaying(false);
              }}
              className={`tv-focus inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.16em] transition ${
                mode === "cinema"
                  ? "bg-[#C8A15A] font-semibold text-[#080706]"
                  : "text-[#B6AC9A] hover:text-[#E7CA88]"
              }`}
            >
              <Film className="h-3.5 w-3.5" /> Cinema ({TV_PLAYLIST.length})
            </button>
            <button
              type="button"
              onClick={() => setMode("gallery")}
              className={`tv-focus inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.16em] transition ${
                mode === "gallery"
                  ? "bg-[#C8A15A] font-semibold text-[#080706]"
                  : "text-[#B6AC9A] hover:text-[#E7CA88]"
              }`}
            >
              <Frame className="h-3.5 w-3.5" /> Art Gallery ({TV_GALLERY_PLATES.length})
            </button>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {mode === "gallery" && (
            <>
              <button
                type="button"
                onClick={() => setAmbientPlaying((v) => !v)}
                className={`tv-focus inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 font-serif-display text-[10px] uppercase tracking-[0.16em] transition ${
                  ambientPlaying
                    ? "border-[#C8A15A] bg-[#C8A15A]/20 text-[#E7CA88]"
                    : "border-[#3A3124] bg-[#0E0C09]/90 text-[#D8CEBC] hover:border-[#C8A15A]"
                }`}
              >
                {ambientPlaying ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                Valinor Harp
              </button>
              <button
                type="button"
                onClick={() => setPlateAutoPlay((v) => !v)}
                className="tv-focus inline-flex items-center gap-1.5 rounded-full border border-[#3A3124] bg-[#0E0C09]/90 px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.16em] text-[#D8CEBC] hover:border-[#C8A15A]"
              >
                {plateAutoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {plateAutoPlay ? "Pause" : "Resume"}
              </button>
              <button
                type="button"
                onClick={() => setPlateIntervalSec((s) => (s === 12 ? 25 : 12))}
                className="tv-focus hidden rounded-full border border-[#3A3124] bg-[#0E0C09]/90 px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#B6AC9A] hover:border-[#C8A15A] sm:inline-flex"
              >
                Pace: {plateIntervalSec}s
              </button>
            </>
          )}

          {mode === "cinema" && (
            <button
              type="button"
              onClick={() => setMarathonAutoNext((v) => !v)}
              title="Automatically advance to the next episode when the current video ends (M)"
              className={`tv-focus inline-flex items-center gap-1.5 rounded-full border px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] transition ${
                marathonAutoNext
                  ? "border-[#C8A15A]/75 bg-[#C8A15A]/15 text-[#E7CA88]"
                  : "border-[#3A3124] bg-[#0E0C09]/90 text-[#9A9080]"
              }`}
            >
              <Repeat className="h-3.5 w-3.5" /> Marathon {marathonAutoNext ? "On" : "Off"}
            </button>
          )}

          <button
            type="button"
            onClick={() => openCastHub(currentVideo.youtubeId, mode)}
            className="tv-focus inline-flex items-center gap-1.5 rounded-full border border-[#C8A15A]/65 bg-[#1B150D]/90 px-3.5 py-2 font-serif-display text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
          >
            <Cast className="h-3.5 w-3.5" /> Cast / QR
          </button>

          <button
            type="button"
            onClick={handleCopyTvLink}
            className="tv-focus hidden items-center gap-1.5 rounded-full border border-[#3A3124] bg-[#0E0C09]/90 px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] hover:border-[#C8A15A] md:inline-flex"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedLink ? "Copied" : "TV Link"}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen (F)"
            className="tv-focus inline-flex items-center gap-1.5 rounded-full border border-[#3A3124] bg-[#0E0C09]/90 px-3.5 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? "Exit" : "Fullscreen"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHudLockedHidden((prev) => {
                const next = !prev;
                setHudVisible(!next);
                return next;
              });
            }}
            title="Hide/Show Cinema HUD (H)"
            className="tv-focus inline-flex items-center justify-center rounded-full border border-[#3A3124] bg-[#0E0C09]/90 p-2 text-[#B6AC9A] hover:border-[#C8A15A] hover:text-[#E7CA88]"
          >
            {hudLockedHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Wake HUD floating pill when user explicitly locked HUD hidden */}
      {hudLockedHidden && (
        <button
          type="button"
          onClick={() => {
            setHudLockedHidden(false);
            setHudVisible(true);
          }}
          className="tv-focus fixed right-5 top-5 z-50 rounded-full border border-[#C8A15A]/50 bg-[#0D0B08]/85 px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.18em] text-[#E7CA88] opacity-40 transition hover:opacity-100"
        >
          Show TV Controls (H)
        </button>
      )}

      {/* =====================================================================
          BOTTOM LIVING ROOM CONTROL BAR (Now Playing + Remote Controls)
         ===================================================================== */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#050403]/96 via-[#050403]/85 to-transparent px-5 pb-5 pt-14 transition-opacity duration-500 md:px-8 ${
          hudVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="pointer-events-auto flex flex-wrap items-end justify-between gap-4">
          {/* Now Playing Info */}
          <div className="max-w-2xl">
            {mode === "cinema" ? (
              <>
                <div className="flex flex-wrap items-center gap-2 font-serif-display text-[11px] uppercase tracking-[0.22em] text-[#C8A15A]">
                  <span>{currentVideo.badge}</span>
                  <span>·</span>
                  <span>{currentVideo.duration}</span>
                  {currentVideo.languages && (
                    <>
                      <span>·</span>
                      <span>{currentVideo.languages} Subtitle Languages</span>
                    </>
                  )}
                </div>
                <h1 className="font-serif-display mt-1 text-xl font-semibold text-[#F4ECDD] md:text-2xl">
                  {currentVideo.title}
                </h1>
                <p className="font-book mt-0.5 line-clamp-1 text-base italic text-[#B6AC9A]">
                  {currentVideo.summary}
                </p>
              </>
            ) : (
              <div className="font-serif-display text-[11px] uppercase tracking-[0.22em] text-[#C8A15A]">
                Living Room Art Gallery · Plate {plateIndex + 1} of {TV_GALLERY_PLATES.length}
              </div>
            )}
          </div>

          {/* 10-Foot Remote Navigation Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              title="Previous (← or P)"
              className="tv-focus inline-flex items-center gap-1 rounded-full border border-[#3A3124] bg-[#120F0B]/95 px-4 py-2.5 font-serif-display text-[11px] uppercase tracking-[0.16em] text-[#E7CA88] transition hover:border-[#C8A15A] hover:bg-[#1E1810]"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>

            <button
              type="button"
              onClick={goNext}
              title="Next (→ or N)"
              className="tv-focus inline-flex items-center gap-1 rounded-full border border-[#3A3124] bg-[#120F0B]/95 px-4 py-2.5 font-serif-display text-[11px] uppercase tracking-[0.16em] text-[#E7CA88] transition hover:border-[#C8A15A] hover:bg-[#1E1810]"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>

            {mode === "cinema" && (
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                title="Browse All Episodes (L)"
                className="tv-focus inline-flex items-center gap-2 rounded-full border border-[#C8A15A] bg-[#C8A15A] px-4 py-2.5 font-serif-display text-[11px] font-semibold uppercase tracking-[0.16em] text-[#080706] transition hover:bg-[#E7CA88]"
              >
                <ListVideo className="h-4 w-4" /> Episodes ({videoIndex + 1}/{TV_PLAYLIST.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => setMode((m) => (m === "cinema" ? "gallery" : "cinema"))}
              className="tv-focus inline-flex items-center gap-1.5 rounded-full border border-[#3A3124] bg-[#120F0B]/95 px-3.5 py-2.5 font-serif-display text-[11px] uppercase tracking-[0.14em] text-[#D8CEBC] sm:hidden"
            >
              {mode === "cinema" ? <Frame className="h-4 w-4" /> : <Film className="h-4 w-4" />}
              {mode === "cinema" ? "Art Mode" : "Cinema"}
            </button>
          </div>
        </div>

        {/* Subtle Remote Shortcut Legend (mode-aware) */}
        <div className="mt-3 hidden items-center gap-4 text-[10px] uppercase tracking-[0.16em] text-[#8A8070] lg:flex">
          {mode === "cinema" ? (
            <>
              <span>← / → Switch Film</span>
              <span>F Fullscreen</span>
              <span>L Episodes</span>
              <span>G Art Gallery</span>
              <span>M Marathon</span>
              <span>H Hide HUD</span>
            </>
          ) : (
            <>
              <span>← / → Switch Plate</span>
              <span>F Fullscreen</span>
              <span>G Return to Cinema</span>
              <span>H Hide HUD</span>
            </>
          )}
        </div>
      </div>

      {/* =====================================================================
          SLIDE-UP 10-FOOT VISUAL EPISODE FILMSTRIP DRAWER
         ===================================================================== */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/75 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="cast-dialog-shell max-h-[76vh] w-full overflow-y-auto border-t border-[#C8A15A]/55 bg-[#0B0906]/98 px-6 pb-8 pt-5 shadow-[0_-24px_80px_rgba(0,0,0,0.9)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto max-w-7xl">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-serif-display text-[10px] uppercase tracking-[0.26em] text-[#C8A15A]">
                    Chronicles of Arda · TV Queue
                  </div>
                  <h2 className="font-serif-display text-xl font-semibold text-[#F4ECDD]">
                    Choose a Film for the Big Screen
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(["All", "Saga", "Nocturne", "Special"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDrawerFilter(tab)}
                      className={`tv-focus rounded-full border px-3.5 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.16em] transition ${
                        drawerFilter === tab
                          ? "border-[#C8A15A] bg-[#C8A15A] font-semibold text-[#080706]"
                          : "border-[#2C261D] bg-[#13100C] text-[#B6AC9A] hover:border-[#C8A15A]/60"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close Episodes Drawer"
                    className="tv-focus ml-2 rounded-full border border-[#3A3124] p-2 text-[#B6AC9A] hover:border-[#C8A15A] hover:text-[#E7CA88]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {filteredPlaylist.map((item) => {
                  const isCurrent = item.id === currentVideo.id;
                  const trueIdx = TV_PLAYLIST.findIndex((p) => p.id === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setVideoIndex(trueIdx >= 0 ? trueIdx : 0);
                        setMode("cinema");
                        setDrawerOpen(false);
                        wakeHud();
                      }}
                      className={`tv-focus group flex h-full flex-col justify-start overflow-hidden border text-left transition ${
                        isCurrent
                          ? "border-[#E7CA88] bg-[#1D170E] shadow-[0_0_24px_rgba(200,161,90,0.25)]"
                          : "border-[#2A241B] bg-[#120F0B] hover:border-[#C8A15A]"
                      }`}
                    >
                      <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-black">
                        <img
                          src={item.thumb}
                          alt={item.title}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <span className="absolute bottom-2 right-2 bg-black/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#E7CA88]">
                          {item.duration}
                        </span>
                        {isCurrent && (
                          <span className="absolute left-2 top-2 bg-[#C8A15A] px-2 py-0.5 font-serif-display text-[9px] font-bold uppercase tracking-[0.18em] text-[#080706]">
                            Now Playing
                          </span>
                        )}
                      </div>
                      <div className="flex-1 p-3.5">
                        <div className="font-serif-display text-[10px] uppercase tracking-[0.2em] text-[#C8A15A]">
                          {item.badge}
                        </div>
                        <div className="font-serif-display mt-1 line-clamp-2 text-sm font-semibold text-[#F4ECDD] group-hover:text-[#E7CA88]">
                          {item.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
