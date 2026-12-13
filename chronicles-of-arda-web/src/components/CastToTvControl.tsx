"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Airplay,
  Cast,
  Check,
  Copy,
  ExternalLink,
  Frame,
  Maximize2,
  Play,
  Share2,
  Sparkles,
  Tv,
  X,
} from "lucide-react";
import { SITE } from "@/lib/content";
import { TV_PLAYLIST, TvVideoItem, findTvVideoById } from "@/lib/tv-catalog";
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

function QrCodeSvg({ value, size = 136 }: { value: string; size?: number }) {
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
      className="rounded-lg border border-[#C8A15A]/40 bg-[#F4ECDD] p-1.5 shadow-[0_0_24px_rgba(200,161,90,0.18)]"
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

export function CastToTvControl() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"cinema" | "gallery">("cinema");
  const [selectedVideo, setSelectedVideo] = useState<TvVideoItem>(TV_PLAYLIST[0]);
  const [castBusy, setCastBusy] = useState(false);
  const [castStatus, setCastStatus] = useState<string | null>(null);
  const [connectedDevice, setConnectedDevice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [airplaySupported, setAirplaySupported] = useState(false);
  const [presentationSupported, setPresentationSupported] = useState(false);
  const [canWebShare, setCanWebShare] = useState(false);
  const airplayVideoRef = useRef<HTMLVideoElement | null>(null);

  // Listen for global "arda:open-cast" custom events from episode cards or CTA buttons
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ youtubeId?: string; mode?: "cinema" | "gallery" }>)
        .detail;
      if (detail?.youtubeId) {
        setSelectedVideo(findTvVideoById(detail.youtubeId));
      }
      if (detail?.mode) {
        setMode(detail.mode);
      }
      setOpen(true);
    };
    window.addEventListener("arda:open-cast", handler);
    return () => window.removeEventListener("arda:open-cast", handler);
  }, []);

  // Close on Escape and warm up Cast capability detection when opened
  useEffect(() => {
    if (!open) return;

    setAirplaySupported(detectAirPlaySupport());
    setPresentationSupported(detectPresentationApiSupport());
    setCanWebShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    setConnectedDevice(getActiveCastDeviceName());

    ensureGoogleCastLoaded().then(() => {
      setConnectedDevice(getActiveCastDeviceName());
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const tvPath = useMemo(() => {
    if (mode === "gallery") return "/tv?mode=gallery";
    return `/tv?v=${encodeURIComponent(selectedVideo.youtubeId)}`;
  }, [mode, selectedVideo.youtubeId]);

  const tvFullUrl = useMemo(() => {
    const base =
      typeof window !== "undefined" && window.location.origin.startsWith("http")
        ? window.location.origin
        : SITE.url.replace(/\/$/, "");
    return `${base}${tvPath}`;
  }, [tvPath]);

  const handleCastNow = async () => {
    setCastBusy(true);
    setCastStatus(null);
    const res = await requestTvCastSession(tvFullUrl);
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
      setCastStatus("Select your Apple TV or AirPlay-enabled Smart TV in the picker.");
    } else {
      setCastStatus(
        "On iPhone, iPad, or Mac, open Control Center → Screen Mirroring → select your Apple TV, then launch Living Room TV Mode below."
      );
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(tvFullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCastStatus(`Open this link on your TV browser: ${tvFullUrl}`);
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
            ? "Chronicles of Arda — Living Room First Age Art Gallery"
            : `${selectedVideo.badge}: ${selectedVideo.title} — Chronicles of Arda TV`,
        text: "Watch Chronicles of Arda in Living Room TV Mode",
        url: tvFullUrl,
      });
    } catch {
      // user cancelled share sheet
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Cast Chronicles of Arda to TV or open Living Room Theater"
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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-4 backdrop-blur-md"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cast-hub-title"
        >
          <div
            className="cast-dialog-shell relative max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-[#C8A15A]/45 bg-[#0D0B08] shadow-[0_30px_90px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#2A241B] bg-[#0D0B08]/95 px-6 py-4 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#C8A15A]/50 bg-[#C8A15A]/12 text-[#E7CA88]">
                  <Tv className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-serif-display text-[10px] uppercase tracking-[0.26em] text-[#C8A15A]">
                    Living Room Theater · 10-Foot Experience
                  </div>
                  <h2
                    id="cast-hub-title"
                    className="font-serif-display text-lg font-semibold text-[#F4ECDD]"
                  >
                    Cast Chronicles of Arda to Your TV
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Cast Hub"
                className="rounded-full border border-[#2C261D] p-2 text-[#9A9080] transition hover:border-[#C8A15A]/60 hover:text-[#E7CA88]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* Mode Switcher */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("cinema")}
                  className={`flex items-center gap-3 border p-3.5 text-left transition ${
                    mode === "cinema"
                      ? "border-[#C8A15A] bg-[#C8A15A]/12 text-[#F4ECDD]"
                      : "border-[#2A241B] bg-[#120F0B] text-[#9A9080] hover:border-[#C8A15A]/45"
                  }`}
                >
                  <Play className="h-4 w-4 shrink-0 text-[#E7CA88]" />
                  <div>
                    <div className="font-serif-display text-xs font-semibold uppercase tracking-[0.16em]">
                      Illustrated Cinema ({TV_PLAYLIST.length} Films)
                    </div>
                    <div className="mt-0.5 text-xs text-[#A39887]">
                      Auto-advancing Parts I–IV, 3H Nocturne &amp; Lore Specials
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("gallery")}
                  className={`flex items-center gap-3 border p-3.5 text-left transition ${
                    mode === "gallery"
                      ? "border-[#C8A15A] bg-[#C8A15A]/12 text-[#F4ECDD]"
                      : "border-[#2A241B] bg-[#120F0B] text-[#9A9080] hover:border-[#C8A15A]/45"
                  }`}
                >
                  <Frame className="h-4 w-4 shrink-0 text-[#E7CA88]" />
                  <div>
                    <div className="font-serif-display text-xs font-semibold uppercase tracking-[0.15em]">
                      Art Gallery ({13} Plates)
                    </div>
                    <div className="mt-0.5 text-xs text-[#A39887]">
                      Slow-panning First Age paintings &amp; Valinor ambient harp
                    </div>
                  </div>
                </button>
              </div>

              {/* 3 Casting Methods + Instant QR */}
              <div className="grid gap-4 md:grid-cols-12">
                <div className="space-y-3 md:col-span-8">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {/* Chromecast / Presentation API */}
                    <div className="flex flex-col justify-between border border-[#2C261D] bg-[#120F0B] p-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 font-serif-display text-xs font-semibold uppercase tracking-[0.15em] text-[#E7CA88]">
                            <Cast className="h-3.5 w-3.5" /> Chromecast / TV Cast
                          </span>
                          {connectedDevice && (
                            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Live
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#A39887]">
                          {presentationSupported
                            ? "Send our 10-foot TV Theater straight to Chromecast, Google TV, or a wireless display."
                            : "Cast directly from Chrome/Edge to Chromecast or Google TV."}
                        </p>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={handleCastNow}
                          disabled={castBusy}
                          className="foil-button gold-button flex-1 justify-center !px-3 !py-2 !text-[10px]"
                        >
                          <Cast className="h-3.5 w-3.5" />
                          {castBusy ? "Searching…" : connectedDevice ? "Switch TV" : "Cast to TV"}
                        </button>
                        {connectedDevice && (
                          <button
                            type="button"
                            onClick={handleDisconnectCast}
                            className="border border-[#3A3124] px-2.5 py-2 text-[10px] uppercase tracking-wider text-[#B6AC9A] hover:border-[#C8A15A]"
                          >
                            Stop
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Apple AirPlay */}
                    <div className="flex flex-col justify-between border border-[#2C261D] bg-[#120F0B] p-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 font-serif-display text-xs font-semibold uppercase tracking-[0.15em] text-[#E7CA88]">
                            <Airplay className="h-3.5 w-3.5" /> Apple TV / AirPlay
                          </span>
                          {airplaySupported && (
                            <span className="rounded-full bg-[#C8A15A]/20 px-2 py-0.5 text-[10px] font-semibold text-[#E7CA88]">
                              Safari
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#A39887]">
                          Stream from Safari, iPhone, iPad, or Mac to Apple TV &amp; AirPlay 2 Smart TVs.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAirPlay}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap border border-[#C8A15A]/55 bg-[#19150F] px-3 py-2 font-serif-display text-[10px] font-semibold uppercase tracking-[0.15em] text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
                      >
                        <Airplay className="h-3.5 w-3.5 shrink-0" />
                        {airplaySupported ? "Open AirPlay Picker" : "AirPlay Guide"}
                      </button>
                      {/* Hidden media element for Safari webkitShowPlaybackTargetPicker */}
                      <video
                        ref={airplayVideoRef}
                        className="hidden"
                        playsInline
                        muted
                        x-webkit-airplay="allow"
                      />
                    </div>
                  </div>

                  {/* Launch Living Room TV Mode directly */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#C8A15A]/45 bg-gradient-to-r from-[#1A150E] to-[#110E0A] p-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 font-serif-display text-xs font-semibold uppercase tracking-[0.16em] text-[#E7CA88]">
                        <Sparkles className="h-3.5 w-3.5" /> Launch Living Room TV Theater
                      </div>
                      <p className="mt-1 text-xs text-[#B6AC9A]">
                        Full-screen 10-foot cinema with remote D-pad keys, auto-hiding HUD &amp; marathon auto-play.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={tvPath}
                        onClick={() => setOpen(false)}
                        className="foil-button gold-button !px-4 !py-2 !text-[10px]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" /> Open TV Mode Now
                      </Link>
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="inline-flex items-center gap-1.5 border border-[#3A3124] bg-[#0F0D0A] px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? "Copied!" : "Copy TV Link"}
                      </button>
                      {canWebShare && (
                        <button
                          type="button"
                          onClick={handleShareToTv}
                          className="inline-flex items-center gap-1.5 border border-[#3A3124] bg-[#0F0D0A] px-3 py-2 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
                        >
                          <Share2 className="h-3.5 w-3.5" /> Share
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Scannable QR Code Card */}
                <div className="flex flex-col items-center justify-center border border-[#2C261D] bg-[#120F0B] p-4 text-center md:col-span-4">
                  <QrCodeSvg value={tvFullUrl} size={132} />
                  <div className="mt-3 font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E7CA88]">
                    Scan or Open on TV
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#9A9080]">
                    Point a phone camera or type{" "}
                    <span className="font-mono text-[#D8CEBC]">chroniclesofarda.com/tv</span>{" "}
                    on any Smart TV browser.
                  </p>
                </div>
              </div>

              {castStatus && (
                <div className="border border-[#C8A15A]/45 bg-[#1B160E] px-4 py-3 text-xs leading-relaxed text-[#E7CA88]">
                  {castStatus}
                </div>
              )}

              {/* Quick Episode Selector (when Cinema mode is active) */}
              {mode === "cinema" && (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">
                      Select Film to Queue on TV
                    </div>
                    <a
                      href={`https://youtu.be/${selectedVideo.youtubeId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#9A9080] transition hover:text-[#E7CA88]"
                    >
                      Open in YouTube TV App <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="grid max-h-60 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {TV_PLAYLIST.map((item) => {
                      const active = item.id === selectedVideo.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedVideo(item)}
                          className={`group flex items-center gap-3 border p-2 text-left transition ${
                            active
                              ? "border-[#C8A15A] bg-[#C8A15A]/14"
                              : "border-[#241F18] bg-[#110F0C] hover:border-[#C8A15A]/50"
                          }`}
                        >
                          <div className="relative h-12 w-20 shrink-0 overflow-hidden bg-black">
                            <img
                              src={item.thumb}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-0.5 right-0.5 bg-black/80 px-1 text-[9px] font-semibold text-[#E7CA88]">
                              {item.duration}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-serif-display text-[9px] uppercase tracking-[0.18em] text-[#C8A15A]">
                              {item.badge}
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
