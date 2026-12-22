"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Airplay,
  Cast,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Film,
  Frame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  QrCode,
  Repeat,
  Share2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { SITE } from "@/lib/content";
import {
  TV_GALLERY_PLATES,
  TV_PLAYLIST,
  TvVideoCategory,
  findTvVideoById,
} from "@/lib/tv-catalog";
import { generateQrMatrix } from "@/lib/qr-svg";
import {
  detectAirPlaySupport,
  detectPresentationApiSupport,
  endActiveCastSession,
  ensureGoogleCastLoaded,
  getActiveCastDeviceName,
  requestTvCastSession,
  triggerAirPlayPicker,
} from "@/lib/cast-bridge";

function QrCodeSvg({ value, size = 124 }: { value: string; size?: number }) {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const count = matrix.length;
  const quiet = 2;
  const viewBoxSize = count + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${value}`}
      className="rounded-lg border border-[#C8A15A]/45 bg-[#F4ECDD] p-1.5 shadow-[0_0_24px_rgba(200,161,90,0.18)]"
    >
      <rect x={0} y={0} width={viewBoxSize} height={viewBoxSize} fill="#F4ECDD" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#0B0906"
            />
          ) : null
        )
      )}
    </svg>
  );
}

/**
 * In-page Cast to TV & Living Room Theater Modal.
 * Opens directly over any page (no page navigation required) with:
 *  - Embedded 16:9 Cinema Player (all 15 films + Marathon Auto-Advance + Fullscreen)
 *  - Ambient 13-Plate First Age Art Gallery + optional Valinor Harp audio
 *  - Native Chromecast / Presentation API, Apple AirPlay, Share & scannable QR code
 */
export function CastToTvControl() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"cinema" | "gallery">("cinema");
  const [videoIndex, setVideoIndex] = useState(0);
  const [plateIndex, setPlateIndex] = useState(0);
  const [plateAutoPlay, setPlateAutoPlay] = useState(true);
  const [marathonAutoNext, setMarathonAutoNext] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<"All" | TvVideoCategory>("All");
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [castBusy, setCastBusy] = useState(false);
  const [castStatus, setCastStatus] = useState<string | null>(null);
  const [connectedDevice, setConnectedDevice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [airplaySupported, setAirplaySupported] = useState(false);
  const [presentationSupported, setPresentationSupported] = useState(false);
  const [canWebShare, setCanWebShare] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [ambientPlaying, setAmbientPlaying] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const airplayVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const harpTimerRef = useRef<number | null>(null);
  const droneNodesRef = useRef<Array<{ osc: OscillatorNode; gain: GainNode }>>([]);

  const currentVideo = TV_PLAYLIST[videoIndex] ?? TV_PLAYLIST[0];
  const currentPlate = TV_GALLERY_PLATES[plateIndex] ?? TV_GALLERY_PLATES[0];

  // Auto-open in-page modal when someone visits a shared/QR link like /?cast=tN6g2emuL1U or /?cast=gallery
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const castParam = params.get("cast");
    if (!castParam) return;
    if (castParam === "gallery") {
      setMode("gallery");
      setOpen(true);
    } else {
      setMode("cinema");
      if (castParam !== "1" && castParam !== "true") {
        const matched = findTvVideoById(castParam);
        const idx = TV_PLAYLIST.findIndex((item) => item.id === matched.id);
        if (idx >= 0) setVideoIndex(idx);
      }
      setOpen(true);
    }
  }, []);

  // Listen for global "arda:open-cast" custom events from any button on any page
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ youtubeId?: string; mode?: "cinema" | "gallery" }>
      ).detail;
      if (detail?.youtubeId) {
        const matched = findTvVideoById(detail.youtubeId);
        const idx = TV_PLAYLIST.findIndex((item) => item.id === matched.id);
        if (idx >= 0) setVideoIndex(idx);
      }
      if (detail?.mode) {
        setMode(detail.mode);
      } else if (detail?.youtubeId) {
        setMode("cinema");
      }
      setOpen(true);
    };
    window.addEventListener("arda:open-cast", handler);
    return () => window.removeEventListener("arda:open-cast", handler);
  }, []);

  const stopGalleryAudio = useCallback(() => {
    if (harpTimerRef.current) {
      window.clearInterval(harpTimerRef.current);
      harpTimerRef.current = null;
    }
    const ctx = audioCtxRef.current;
    for (const d of droneNodesRef.current) {
      try {
        if (ctx) {
          d.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
          d.osc.stop(ctx.currentTime + 0.35);
        } else {
          d.osc.stop();
        }
      } catch {
        // ignore
      }
    }
    droneNodesRef.current = [];
  }, []);

  // Lock background scroll & initialize Cast capabilities while modal is open
  useEffect(() => {
    if (!open) {
      stopGalleryAudio();
      setAmbientPlaying(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    setAirplaySupported(detectAirPlaySupport());
    setPresentationSupported(detectPresentationApiSupport());
    setCanWebShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    setConnectedDevice(getActiveCastDeviceName());

    ensureGoogleCastLoaded().then(() => {
      setConnectedDevice(getActiveCastDeviceName());
    });

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, stopGalleryAudio]);

  // Built-in Valinor Harp audio for Art Gallery mode inside the modal
  useEffect(() => {
    if (!open || !ambientPlaying || mode !== "gallery") {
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
      g.gain.exponentialRampToValueAtTime(f < 100 ? 0.34 : 0.14, ctx.currentTime + 1.2);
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
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 2.9);
      osc.connect(g);
      g.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 3.0);
    };
    pluck();
    harpTimerRef.current = window.setInterval(pluck, 2800);

    return () => stopGalleryAudio();
  }, [open, ambientPlaying, mode, stopGalleryAudio]);

  // Auto-advance Art Gallery plates every 12s
  useEffect(() => {
    if (!open || mode !== "gallery" || !plateAutoPlay) return;
    const t = window.setInterval(() => {
      setPlateIndex((i) => (i + 1) % TV_GALLERY_PLATES.length);
    }, 12000);
    return () => window.clearInterval(t);
  }, [open, mode, plateAutoPlay]);

  // Auto-advance next film when YouTube finishes (Marathon mode)
  useEffect(() => {
    if (!open || mode !== "cinema") return;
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
        // ignore
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, mode, marathonAutoNext]);

  const goNext = useCallback(() => {
    if (mode === "gallery") {
      setPlateIndex((i) => (i + 1) % TV_GALLERY_PLATES.length);
    } else {
      setVideoIndex((i) => (i + 1) % TV_PLAYLIST.length);
    }
  }, [mode]);

  const goPrev = useCallback(() => {
    if (mode === "gallery") {
      setPlateIndex((i) => (i - 1 + TV_GALLERY_PLATES.length) % TV_GALLERY_PLATES.length);
    } else {
      setVideoIndex((i) => (i - 1 + TV_PLAYLIST.length) % TV_PLAYLIST.length);
    }
  }, [mode]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (stageRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if browser denies fullscreen
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Keyboard & TV remote shortcuts while modal is open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "escape") {
        if (!document.fullscreenElement) setOpen(false);
      } else if (key === "arrowright" || key === "n") {
        e.preventDefault();
        goNext();
      } else if (key === "arrowleft" || key === "p") {
        e.preventDefault();
        goPrev();
      } else if (key === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === "g") {
        e.preventDefault();
        setMode((m) => (m === "cinema" ? "gallery" : "cinema"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, goNext, goPrev, toggleFullscreen]);

  const tvShareUrl = useMemo(() => {
    const base =
      typeof window !== "undefined" && window.location.origin.startsWith("http")
        ? window.location.origin
        : SITE.url.replace(/\/$/, "");
    if (mode === "gallery") return `${base}/?cast=gallery`;
    return `${base}/?cast=${encodeURIComponent(currentVideo.youtubeId)}`;
  }, [mode, currentVideo.youtubeId]);

  const embedSrc = useMemo(() => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://chroniclesofarda.com";
    return `https://www.youtube-nocookie.com/embed/${currentVideo.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(origin)}`;
  }, [currentVideo.youtubeId]);

  const filteredPlaylist = useMemo(() => {
    if (categoryFilter === "All") return TV_PLAYLIST;
    return TV_PLAYLIST.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  const handleCastNow = async () => {
    setCastBusy(true);
    setCastStatus(null);
    const res = await requestTvCastSession(tvShareUrl);
    setCastBusy(false);
    setCastStatus(res.message);
    setConnectedDevice(getActiveCastDeviceName());
  };

  const handleDisconnectCast = () => {
    endActiveCastSession();
    setConnectedDevice(null);
    setCastStatus("Disconnected from Cast device.");
  };

  const handleAirPlay = () => {
    const opened = triggerAirPlayPicker(airplayVideoRef.current);
    if (opened) {
      setCastStatus("Select your Apple TV or AirPlay 2 TV in the picker.");
    } else {
      setCastStatus(
        "On iPhone, iPad, or Mac: open Control Center → Screen Mirroring → select your Apple TV, then press Fullscreen here."
      );
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(tvShareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCastStatus(`Open this link on your TV browser: ${tvShareUrl}`);
    }
  };

  const handleShareToTv = async () => {
    if (typeof navigator === "undefined" || !navigator.share) {
      await handleCopyUrl();
      return;
    }
    try {
      await navigator.share({
        title:
          mode === "gallery"
            ? "Chronicles of Arda — First Age Art Gallery"
            : `${currentVideo.badge}: ${currentVideo.title}`,
        text: "Watch Chronicles of Arda on TV",
        url: tvShareUrl,
      });
    } catch {
      // cancelled
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Cast Chronicles of Arda to TV & Watch in Theater Popup"
        aria-label="Cast to TV"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition ${
          connectedDevice
            ? "border-[#C8A15A] bg-[#C8A15A]/20 text-[#E7CA88] shadow-[0_0_16px_rgba(200,161,90,0.28)]"
            : "border-[#2C261D] bg-[#110F0C] text-[#9A9080] hover:border-[#C8A15A]/60 hover:text-[#E7CA88]"
        }`}
      >
        <Cast className="h-3.5 w-3.5" />
        <span className="hidden 2xl:inline">
          {connectedDevice ? "Casting" : "Cast to TV"}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/84 p-3 backdrop-blur-md sm:p-5"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cast-hub-title"
        >
          <div
            className="cast-dialog-shell relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden border border-[#C8A15A]/50 bg-[#0B0907] shadow-[0_32px_100px_rgba(0,0,0,0.92)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262018] bg-[#0F0C09] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C8A15A]/55 bg-[#C8A15A]/15 text-[#E7CA88]">
                  <Tv className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-serif-display text-[10px] uppercase tracking-[0.24em] text-[#C8A15A]">
                    Living Room Cast &amp; Theater
                  </div>
                  <h2
                    id="cast-hub-title"
                    className="font-serif-display text-base font-semibold text-[#F4ECDD]"
                  >
                    Watch &amp; Cast Chronicles of Arda to Your TV
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Cinema / Art Gallery Switcher */}
                <div className="inline-flex items-center gap-1 rounded-full border border-[#2C261D] bg-[#090806] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("cinema");
                      setAmbientPlaying(false);
                    }}
                    className={`tv-focus inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-serif-display text-[10px] uppercase tracking-[0.15em] transition ${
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
                    className={`tv-focus inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-serif-display text-[10px] uppercase tracking-[0.15em] transition ${
                      mode === "gallery"
                        ? "bg-[#C8A15A] font-semibold text-[#080706]"
                        : "text-[#B6AC9A] hover:text-[#E7CA88]"
                    }`}
                  >
                    <Frame className="h-3.5 w-3.5" /> Art Gallery (13)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Cast Modal"
                  className="tv-focus rounded-full border border-[#2C261D] p-2 text-[#9A9080] transition hover:border-[#C8A15A]/60 hover:text-[#E7CA88]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {/* Embedded 16:9 TV Stage (Cinema Player OR First Age Art Gallery) */}
              <div
                ref={stageRef}
                className="relative flex w-full items-center justify-center overflow-hidden border border-[#2C261D] bg-black shadow-[0_12px_40px_rgba(0,0,0,0.7)]"
              >
                <div className="relative aspect-video max-h-[54vh] w-full">
                  {mode === "cinema" ? (
                    <iframe
                      ref={iframeRef}
                      key={currentVideo.youtubeId}
                      src={embedSrc}
                      title={`${currentVideo.badge}: ${currentVideo.title}`}
                      className="absolute inset-0 h-full w-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                      onLoad={() => {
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
                  ) : (
                    <div className="absolute inset-0 overflow-hidden bg-black">
                      <img
                        key={currentPlate.id}
                        src={currentPlate.image}
                        alt={currentPlate.title}
                        className="tv-gallery-kenburns absolute inset-0 h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050403]/92 via-transparent to-[#050403]/45" />
                      <div className="pointer-events-none absolute inset-3 border border-[#C8A15A]/25" />

                      <div className="pointer-events-none absolute bottom-5 left-6 right-6 max-w-xl">
                        <div className="font-serif-display text-[10px] uppercase tracking-[0.26em] text-[#E7CA88]">
                          {currentPlate.era} · Plate {plateIndex + 1} / {TV_GALLERY_PLATES.length}
                        </div>
                        <div className="font-serif-display mt-1 text-xl font-semibold text-[#F4ECDD] drop-shadow sm:text-3xl">
                          {currentPlate.title}
                        </div>
                        <p className="font-book mt-1.5 text-sm italic text-[#E3D7C3] sm:text-lg">
                          &ldquo;{currentPlate.caption}&rdquo;
                        </p>
                      </div>

                      {isFullscreen && (
                        <button
                          type="button"
                          onClick={toggleFullscreen}
                          className="tv-focus absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-[#C8A15A]/60 bg-black/75 px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.16em] text-[#E7CA88]"
                        >
                          <Minimize2 className="h-3.5 w-3.5" /> Exit Fullscreen
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Cast, AirPlay, Playback & Fullscreen Control Strip */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#262018] bg-[#120F0B] p-3.5">
                <div className="min-w-0 flex-1">
                  {mode === "cinema" ? (
                    <>
                      <div className="font-serif-display text-[10px] uppercase tracking-[0.22em] text-[#C8A15A]">
                        {currentVideo.badge} · {currentVideo.duration}
                        {currentVideo.languages ? ` · ${currentVideo.languages} Languages` : ""}
                      </div>
                      <div className="truncate font-serif-display text-sm font-semibold text-[#F4ECDD] sm:text-base">
                        {currentVideo.title}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-serif-display text-[10px] uppercase tracking-[0.22em] text-[#C8A15A]">
                        First Age Art Gallery · Plate {plateIndex + 1} of {TV_GALLERY_PLATES.length}
                      </div>
                      <div className="truncate font-serif-display text-sm font-semibold text-[#F4ECDD]">
                        {currentPlate.title}
                      </div>
                    </>
                  )}
                </div>

                {/* Primary Cast + Playback Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCastNow}
                    disabled={castBusy}
                    title={
                      presentationSupported
                        ? "Cast to Chromecast, Google TV, or wireless display"
                        : "Cast to Chromecast / Smart TV"
                    }
                    className="foil-button gold-button tv-focus !px-3.5 !py-2 !text-[10px]"
                  >
                    <Cast className="h-3.5 w-3.5" />
                    {castBusy
                      ? "Searching…"
                      : connectedDevice
                        ? `Casting: ${connectedDevice}`
                        : "Cast to TV"}
                  </button>

                  {connectedDevice && (
                    <button
                      type="button"
                      onClick={handleDisconnectCast}
                      className="tv-focus border border-[#3A3124] px-2.5 py-2 font-serif-display text-[10px] uppercase tracking-wider text-[#B6AC9A] hover:border-[#C8A15A]"
                    >
                      Stop
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleAirPlay}
                    className="tv-focus inline-flex items-center gap-1.5 whitespace-nowrap border border-[#C8A15A]/55 bg-[#19150F] px-3 py-2 font-serif-display text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
                  >
                    <Airplay className="h-3.5 w-3.5 shrink-0" />
                    {airplaySupported ? "AirPlay" : "Apple TV"}
                  </button>

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    title="Expand TV Theater to Fullscreen (F)"
                    className="tv-focus inline-flex items-center gap-1.5 border border-[#3A3124] bg-[#0E0C09] px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                    Fullscreen
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowQrPanel((v) => !v)}
                    className={`tv-focus inline-flex items-center gap-1.5 border px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] transition ${
                      showQrPanel
                        ? "border-[#C8A15A] bg-[#C8A15A]/20 text-[#E7CA88]"
                        : "border-[#3A3124] bg-[#0E0C09] text-[#D8CEBC] hover:border-[#C8A15A]"
                    }`}
                  >
                    <QrCode className="h-3.5 w-3.5" /> TV QR / Link
                  </button>

                  {/* Hidden video element for Safari webkitShowPlaybackTargetPicker */}
                  <video
                    ref={airplayVideoRef}
                    className="hidden"
                    playsInline
                    muted
                    x-webkit-airplay="allow"
                  />
                </div>
              </div>

              {/* Secondary Playback Controls (Prev/Next, Marathon or Valinor Harp) */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    className="tv-focus inline-flex items-center gap-1 rounded-full border border-[#2E271D] bg-[#110E0B] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.15em] text-[#E7CA88] hover:border-[#C8A15A]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    className="tv-focus inline-flex items-center gap-1 rounded-full border border-[#2E271D] bg-[#110E0B] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.15em] text-[#E7CA88] hover:border-[#C8A15A]"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>

                  {mode === "cinema" ? (
                    <button
                      type="button"
                      onClick={() => setMarathonAutoNext((v) => !v)}
                      className={`tv-focus inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] transition ${
                        marathonAutoNext
                          ? "border-[#C8A15A]/75 bg-[#C8A15A]/15 text-[#E7CA88]"
                          : "border-[#2E271D] bg-[#110E0B] text-[#9A9080]"
                      }`}
                    >
                      <Repeat className="h-3 w-3" /> Auto-Next {marathonAutoNext ? "On" : "Off"}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setAmbientPlaying((v) => !v)}
                        className={`tv-focus inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] transition ${
                          ambientPlaying
                            ? "border-[#C8A15A] bg-[#C8A15A]/20 text-[#E7CA88]"
                            : "border-[#2E271D] bg-[#110E0B] text-[#D8CEBC] hover:border-[#C8A15A]"
                        }`}
                      >
                        {ambientPlaying ? (
                          <Volume2 className="h-3 w-3" />
                        ) : (
                          <VolumeX className="h-3 w-3" />
                        )}
                        Valinor Harp
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlateAutoPlay((v) => !v)}
                        className="tv-focus inline-flex items-center gap-1.5 rounded-full border border-[#2E271D] bg-[#110E0B] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] hover:border-[#C8A15A]"
                      >
                        {plateAutoPlay ? (
                          <Pause className="h-3 w-3" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        {plateAutoPlay ? "Pause Slideshow" : "Resume Slideshow"}
                      </button>
                    </>
                  )}
                </div>

                {mode === "cinema" && (
                  <a
                    href={`https://youtu.be/${currentVideo.youtubeId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#9A9080] transition hover:text-[#E7CA88]"
                  >
                    Open in YouTube TV App <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {/* Status Feedback Banner */}
              {castStatus && (
                <div className="mt-3 border border-[#C8A15A]/45 bg-[#1B160E] px-4 py-2.5 text-xs leading-relaxed text-[#E7CA88]">
                  {castStatus}
                </div>
              )}

              {/* Expandable Smart TV QR & Link Pairing Panel (stays right inside the popup!) */}
              {showQrPanel && (
                <div className="mt-3 flex flex-wrap items-center gap-5 border border-[#C8A15A]/40 bg-[#120F0B] p-4">
                  <QrCodeSvg value={tvShareUrl} size={116} />
                  <div className="min-w-[200px] flex-1">
                    <div className="font-serif-display text-xs font-semibold uppercase tracking-[0.18em] text-[#E7CA88]">
                      Open Directly on Your Smart TV or Phone
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#A39887]">
                      {mode === "gallery"
                        ? "Scan this QR code or copy the link below — opening it launches the First Age Art Gallery directly in the TV popup."
                        : "Scan this QR code or copy the direct link below — opening it launches this exact film directly in the TV popup."}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="tv-focus inline-flex items-center gap-1.5 border border-[#C8A15A]/55 bg-[#19150F] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.15em] text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copied ? "Link Copied!" : "Copy TV Link"}
                      </button>
                      {canWebShare && (
                        <button
                          type="button"
                          onClick={handleShareToTv}
                          className="tv-focus inline-flex items-center gap-1.5 border border-[#3A3124] bg-[#0E0C09] px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.15em] text-[#D8CEBC] hover:border-[#C8A15A]"
                        >
                          <Share2 className="h-3.5 w-3.5" /> Share to TV
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Up Next / Full 15-Film Queue Strip inside the Modal */}
              {mode === "cinema" && (
                <div className="mt-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">
                      Select Film to Watch or Cast ({TV_PLAYLIST.length})
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(["All", "Saga", "Nocturne", "Special"] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setCategoryFilter(tab)}
                          className={`tv-focus rounded-full border px-2.5 py-1 font-serif-display text-[10px] uppercase tracking-[0.14em] transition ${
                            categoryFilter === tab
                              ? "border-[#C8A15A] bg-[#C8A15A] font-semibold text-[#080706]"
                              : "border-[#2C261D] bg-[#13100C] text-[#B6AC9A] hover:border-[#C8A15A]/60"
                          }`}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid items-stretch gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredPlaylist.map((item) => {
                      const active = item.id === currentVideo.id;
                      const trueIdx = TV_PLAYLIST.findIndex((p) => p.id === item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setVideoIndex(trueIdx >= 0 ? trueIdx : 0)}
                          className={`tv-focus group flex items-center gap-3 border p-2 text-left transition ${
                            active
                              ? "border-[#E7CA88] bg-[#C8A15A]/16 shadow-[0_0_18px_rgba(200,161,90,0.2)]"
                              : "border-[#241F18] bg-[#110F0C] hover:border-[#C8A15A]/55"
                          }`}
                        >
                          <div className="relative h-12 w-20 shrink-0 overflow-hidden bg-black">
                            <img
                              src={item.thumb}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-0.5 right-0.5 bg-black/85 px-1 font-mono text-[9px] font-semibold text-[#E7CA88]">
                              {item.duration}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 font-serif-display text-[9px] uppercase tracking-[0.18em] text-[#C8A15A]">
                              <span>{item.badge}</span>
                              {active && (
                                <span className="rounded bg-[#C8A15A] px-1 text-[8px] font-bold text-[#080706]">
                                  Playing
                                </span>
                              )}
                            </div>
                            <div className="truncate font-serif-display text-xs font-semibold text-[#F4ECDD] group-hover:text-[#E7CA88]">
                              {item.title}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
