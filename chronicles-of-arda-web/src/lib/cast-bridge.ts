"use client";

export type CastConnectionState = "idle" | "ready" | "connecting" | "connected" | "unavailable";

export interface CastCapabilitySnapshot {
  chromecastSdkReady: boolean;
  presentationApiAvailable: boolean;
  airplayAvailable: boolean;
  isConnected: boolean;
  deviceName: string | null;
}

interface CastSessionLike {
  getCastDevice?: () => { friendlyName?: string };
  endSession?: (stopCasting: boolean) => void;
}

interface CastContextLike {
  setOptions: (opts: { receiverApplicationId: string; autoJoinPolicy: string }) => void;
  requestSession: () => Promise<void>;
  getCurrentSession: () => CastSessionLike | null;
  getCastState?: () => string;
  addEventListener?: (type: string, cb: () => void) => void;
  removeEventListener?: (type: string, cb: () => void) => void;
}

interface CastWindow extends Window {
  __onGCastApiAvailable?: (isAvailable: boolean) => void;
  chrome?: {
    cast?: {
      media?: { DEFAULT_MEDIA_RECEIVER_APP_ID?: string };
      AutoJoinPolicy?: { ORIGIN_SCOPED?: string };
    };
  };
  cast?: {
    framework?: {
      CastContext: { getInstance: () => CastContextLike };
      CastContextEventType?: { SESSION_STATE_CHANGED: string; CAST_STATE_CHANGED: string };
    };
  };
  WebKitPlaybackTargetAvailabilityEvent?: unknown;
}

interface PresentationRequestCtor {
  new (urls: string[]): {
    start: () => Promise<{ terminate?: () => void }>;
  };
}

let castLoaderPromise: Promise<boolean> | null = null;
let castInitialized = false;

export function detectAirPlaySupport(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as CastWindow;
  if (typeof w.WebKitPlaybackTargetAvailabilityEvent !== "undefined") return true;
  if (typeof document !== "undefined") {
    const v = document.createElement("video") as HTMLVideoElement & {
      webkitShowPlaybackTargetPicker?: () => void;
    };
    return typeof v.webkitShowPlaybackTargetPicker === "function";
  }
  return false;
}

export function detectPresentationApiSupport(): boolean {
  if (typeof window === "undefined") return false;
  return "PresentationRequest" in window;
}

/**
 * Lazily loads Google Cast Sender SDK only when the user opens the Cast Hub or clicks Cast.
 * Keeps initial page load fast and avoids external script overhead for non-casting visitors.
 */
export function ensureGoogleCastLoaded(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const w = window as unknown as CastWindow;

  if (w.cast?.framework?.CastContext && castInitialized) {
    return Promise.resolve(true);
  }
  if (castLoaderPromise) return castLoaderPromise;

  castLoaderPromise = new Promise<boolean>((resolve) => {
    const initCast = () => {
      try {
        const ctx = w.cast?.framework?.CastContext?.getInstance();
        if (!ctx) {
          resolve(false);
          return;
        }
        if (!castInitialized) {
          ctx.setOptions({
            receiverApplicationId:
              w.chrome?.cast?.media?.DEFAULT_MEDIA_RECEIVER_APP_ID || "CC1AD845",
            autoJoinPolicy:
              w.chrome?.cast?.AutoJoinPolicy?.ORIGIN_SCOPED || "origin_scoped",
          });
          castInitialized = true;
        }
        resolve(true);
      } catch {
        resolve(false);
      }
    };

    if (w.cast?.framework?.CastContext) {
      initCast();
      return;
    }

    const prevHandler = w.__onGCastApiAvailable;
    w.__onGCastApiAvailable = (isAvailable: boolean) => {
      prevHandler?.(isAvailable);
      if (isAvailable) initCast();
      else resolve(false);
    };

    if (!document.getElementById("arda-cast-sender-sdk")) {
      const script = document.createElement("script");
      script.id = "arda-cast-sender-sdk";
      script.src = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";
      script.async = true;
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    }

    // Timeout cleanly if browser blocks or doesn't support Google Cast
    window.setTimeout(() => {
      if (!castInitialized) resolve(Boolean(w.cast?.framework?.CastContext));
    }, 3500);
  });

  return castLoaderPromise;
}

export function getActiveCastDeviceName(): string | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as CastWindow;
  try {
    const session = w.cast?.framework?.CastContext?.getInstance()?.getCurrentSession();
    return session?.getCastDevice?.()?.friendlyName || null;
  } catch {
    return null;
  }
}

export function endActiveCastSession(): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as CastWindow;
  try {
    const session = w.cast?.framework?.CastContext?.getInstance()?.getCurrentSession();
    session?.endSession?.(true);
  } catch {
    // ignore
  }
}

/**
 * Triggers native Google Cast picker first, then falls back to W3C Presentation API
 * (which casts the `/tv` Living Room Theater URL directly to secondary displays / Chromecast).
 */
export async function requestTvCastSession(
  tvTargetUrl: string
): Promise<{ ok: boolean; method: "chromecast" | "presentation" | "manual"; message: string }> {
  if (typeof window === "undefined") {
    return { ok: false, method: "manual", message: "Open in a browser to cast." };
  }

  const w = window as unknown as CastWindow & {
    PresentationRequest?: PresentationRequestCtor;
  };

  // 1. Try W3C Presentation API with the live /tv Living Room Cinema URL (best experience for interactive site + YouTube)
  if (typeof w.PresentationRequest === "function") {
    try {
      const req = new w.PresentationRequest([tvTargetUrl]);
      await req.start();
      return {
        ok: true,
        method: "presentation",
        message: "Connected! Living Room TV Mode is now displaying on your TV.",
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "AbortError" || name === "NotAllowedError") {
        return {
          ok: false,
          method: "presentation",
          message: "Cast picker closed. Click Cast again or open the TV link directly.",
        };
      }
      // Fall through to Google Cast SDK
    }
  }

  // 2. Try Google Cast SDK
  const sdkOk = await ensureGoogleCastLoaded();
  if (sdkOk && w.cast?.framework?.CastContext) {
    try {
      const ctx = w.cast.framework.CastContext.getInstance();
      await ctx.requestSession();
      const name = getActiveCastDeviceName();
      return {
        ok: true,
        method: "chromecast",
        message: name
          ? `Connected to ${name}. Open TV Theater for full-screen living room playback.`
          : "Connected to your Cast device.",
      };
    } catch {
      return {
        ok: false,
        method: "manual",
        message:
          "No Chromecast selected. In Chrome or Edge, click the ⋮ menu → Cast, save, and share → Cast…, or open chroniclesofarda.com/tv on your Smart TV.",
      };
    }
  }

  return {
    ok: false,
    method: "manual",
    message:
      "Use Chrome/Edge's Cast menu (⋮ → Cast…), Safari AirPlay, or scan the QR code to launch Living Room TV Mode directly on your TV.",
  };
}

/**
 * Attempts to open Safari's native AirPlay playback target picker.
 */
export function triggerAirPlayPicker(videoEl?: HTMLVideoElement | null): boolean {
  if (!videoEl) return false;
  const target = videoEl as HTMLVideoElement & {
    webkitShowPlaybackTargetPicker?: () => void;
  };
  if (typeof target.webkitShowPlaybackTargetPicker === "function") {
    try {
      target.webkitShowPlaybackTargetPicker();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Helper to open the global Cast Hub modal from any button across the site.
 */
export function openCastHub(youtubeId?: string, mode?: "cinema" | "gallery") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("arda:open-cast", { detail: { youtubeId, mode } })
  );
}
