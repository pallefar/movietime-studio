"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const ATTR_KEY = "arda_traffic_attr_v1";

type Attribution = {
  source: string;
  medium: string;
  campaign: string;
  content: string;
  referrer: string;
  landedAt: string;
};

function inferSourceFromReferrer(ref: string): { source: string; medium: string } {
  if (!ref) return { source: "direct", medium: "direct" };
  try {
    const host = new URL(ref).hostname.toLowerCase();
    if (host.includes("chroniclesofarda.com")) return { source: "internal", medium: "internal" };
    if (host.includes("bsky.app") || host.includes("bsky.social")) return { source: "bluesky", medium: "social" };
    if (host === "t.co" || host.includes("x.com") || host.includes("twitter.com")) return { source: "x", medium: "social" };
    if (host.includes("tiktok.com")) return { source: "tiktok", medium: "social" };
    if (host.includes("pinterest.")) return { source: "pinterest", medium: "social" };
    if (host.includes("reddit.com") || host.includes("redd.it")) return { source: "reddit", medium: "social" };
    if (host.includes("instagram.com")) return { source: "instagram", medium: "social" };
    if (host.includes("facebook.com") || host.includes("fb.me") || host.includes("fb.com")) return { source: "facebook", medium: "social" };
    if (host.includes("youtube.com") || host.includes("youtu.be")) return { source: "youtube", medium: "video" };
    if (host.includes("google.")) return { source: "google", medium: "organic" };
    if (host.includes("bing.com") || host.includes("duckduckgo.com") || host.includes("ecosia.org")) return { source: "search", medium: "organic" };
    if (host.includes("chatgpt.com") || host.includes("perplexity.ai") || host.includes("claude.ai")) return { source: "ai_search", medium: "referral" };
    return { source: host.replace(/^www\./, "").slice(0, 48), medium: "referral" };
  } catch {
    return { source: "direct", medium: "direct" };
  }
}

function readStoredAttr(): Attribution | null {
  try {
    const raw = window.localStorage.getItem(ATTR_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Attribution;
  } catch {
    return null;
  }
}

function sendBeaconEvent(payload: Record<string, string>) {
  try {
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/utm-click", blob);
    } else {
      fetch("/api/utm-click", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => null);
    }
  } catch {
    // ignore tracking failures
  }
}

export function TrafficAttributionTracker() {
  const pathname = usePathname();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlSource = (params.get("utm_source") || "").trim().toLowerCase();
    const urlMedium = (params.get("utm_medium") || "").trim().toLowerCase();
    const urlCampaign = (params.get("utm_campaign") || "").trim().toLowerCase();
    const urlContent = (params.get("utm_content") || "").trim().toLowerCase();
    const ref = document.referrer || "";

    let attr = readStoredAttr();
    const inferred = inferSourceFromReferrer(ref);

    if (urlSource) {
      attr = {
        source: urlSource,
        medium: urlMedium || "social",
        campaign: urlCampaign || "site_visit",
        content: urlContent || "",
        referrer: ref.slice(0, 180),
        landedAt: new Date().toISOString(),
      };
      try {
        window.localStorage.setItem(ATTR_KEY, JSON.stringify(attr));
      } catch {}
    } else if (!attr || (attr.source === "direct" && inferred.source !== "direct" && inferred.source !== "internal")) {
      const src = inferred.source === "internal" ? (attr?.source || "direct") : inferred.source;
      const med = inferred.source === "internal" ? (attr?.medium || "direct") : inferred.medium;
      attr = {
        source: src,
        medium: med,
        campaign: "organic_visit",
        content: "",
        referrer: ref.slice(0, 180),
        landedAt: new Date().toISOString(),
      };
      try {
        window.localStorage.setItem(ATTR_KEY, JSON.stringify(attr));
      } catch {}
    }

    // Avoid double-logging /links which logs its own links_hub page_view
    const currentPath = pathname || window.location.pathname || "/";
    if (currentPath !== "/links" && currentPath !== "/links/") {
      const sessionKey = `arda_pv_${currentPath}`;
      if (!window.sessionStorage.getItem(sessionKey)) {
        window.sessionStorage.setItem(sessionKey, "1");
        sendBeaconEvent({
          source: attr.source,
          medium: attr.medium,
          campaign: attr.campaign,
          content: attr.content,
          referrer: attr.referrer,
          targetId: "site_visit",
          path: currentPath,
        });
      }
    }

    // Tag outbound Shopify & YouTube clicks with persisted original traffic source
    const onClick = (ev: MouseEvent) => {
      const el = (ev.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!el) return;
      const href = el.getAttribute("href") || "";
      if (!href.startsWith("http")) return;
      const latest = readStoredAttr() || attr;
      try {
        const dest = new URL(href);
        if (dest.hostname.includes("shop.chroniclesofarda.com")) {
          if (!dest.searchParams.has("utm_source")) {
            dest.searchParams.set("utm_source", latest.source || "direct");
            dest.searchParams.set("utm_medium", latest.medium || "referral");
            dest.searchParams.set("utm_campaign", latest.campaign || "arda_web");
            el.setAttribute("href", dest.toString());
          }
          sendBeaconEvent({
            source: latest.source,
            medium: latest.medium,
            campaign: latest.campaign,
            targetId: "shopify_merch",
            path: currentPath,
          });
        } else if (dest.hostname.includes("youtube.com") || dest.hostname.includes("youtu.be")) {
          sendBeaconEvent({
            source: latest.source,
            medium: latest.medium,
            campaign: latest.campaign,
            targetId: dest.searchParams.get("sub_confirmation") ? "youtube_subscribe" : "youtube_outbound",
            path: currentPath,
          });
        }
      } catch {
        // ignore malformed hrefs
      }
    };

    document.addEventListener("click", onClick, true);

    // Lightweight client error telemetry -> /api/debug-log (capped at 3 per session)
    const reportClientErr = (level: string, message: string, stack = "") => {
      try {
        const cnt = Number(window.sessionStorage.getItem("arda_dbg_cnt") || "0");
        if (cnt >= 3) return;
        const key = `arda_dbg_${message.slice(0, 48)}`;
        if (window.sessionStorage.getItem(key)) return;
        window.sessionStorage.setItem(key, "1");
        window.sessionStorage.setItem("arda_dbg_cnt", String(cnt + 1));
        const payload = JSON.stringify({
          source: "web_client",
          level,
          route: currentPath,
          message: message.slice(0, 400),
          stack: stack.slice(0, 1200),
          meta: { href: window.location.href.slice(0, 200), vw: window.innerWidth },
        });
        if (navigator.sendBeacon) {
          navigator.sendBeacon("/api/debug-log", new Blob([payload], { type: "application/json" }));
        } else {
          fetch("/api/debug-log", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true }).catch(() => null);
        }
      } catch {
        // ignore telemetry errors
      }
    };
    const onWinErr = (ev: ErrorEvent) => {
      if (ev.message && !ev.message.includes("ResizeObserver")) {
        reportClientErr("error", ev.message, ev.error?.stack || `${ev.filename || ""}:${ev.lineno || 0}`);
      }
    };
    const onUnhandled = (ev: PromiseRejectionEvent) => {
      const msg = ev.reason instanceof Error ? ev.reason.message : String(ev.reason || "Unhandled promise rejection");
      const stk = ev.reason instanceof Error ? ev.reason.stack || "" : "";
      reportClientErr("error", msg, stk);
    };
    window.addEventListener("error", onWinErr);
    window.addEventListener("unhandledrejection", onUnhandled);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("error", onWinErr);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, [pathname]);

  return null;
}
