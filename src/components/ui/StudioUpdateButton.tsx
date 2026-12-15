"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Cpu,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";

type FleetWorkerStatus = {
  workerId: string;
  workerName: string;
  version: string;
  busy: boolean;
  activeJob: string | null;
  lastSeenAt: string;
  needsUpdate: boolean;
};

type StudioUpdateStatus = {
  ok: boolean;
  checkedAt: string;
  cloudUrl: string;
  cloudConnected: boolean;
  branch: string;
  localCommit: { hash: string; subject: string; date: string };
  remoteCommit: { hash: string; subject: string; date: string };
  commitsBehind: number;
  commitsAhead: number;
  incomingCommits: string[];
  hasTrackedChanges: boolean;
  studioUpdateAvailable: boolean;
  localCompanionVersion: string;
  cloudCompanionVersion: string;
  localCompanionBehind: boolean;
  outdatedIdleCompanions: number;
  youtubeOAuthSynced: boolean;
  launchReadyCount: number | null;
  launchTotalCount: number | null;
  queueStats: { queued?: number; claimed?: number; completed?: number; failed?: number } | null;
  fleetWorkers: FleetWorkerStatus[];
};

export function StudioUpdateButton({ variant = "light" }: { variant?: "light" | "dark" }) {
  const [status, setStatus] = useState<StudioUpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const checkUpdates = useCallback(async (skipFetch = false) => {
    setChecking(true);
    try {
      const res = await fetch(`/api/studio/update${skipFetch ? "?skipFetch=1" : ""}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as StudioUpdateStatus;
        setStatus(data);
      }
    } catch {
      // ignore transient offline checks
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    checkUpdates(false);
    const id = window.setInterval(() => checkUpdates(false), 5 * 60_000);
    return () => window.clearInterval(id);
  }, [checkUpdates]);

  const runAction = async (
    action: "update_studio" | "update_companions" | "sync_cloud" | "hydrate_from_cloud"
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/studio/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, includeCompanions: true }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string; updated?: boolean };
      if (!res.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || "Action failed" });
      } else {
        setFeedback({ ok: true, text: data.message || "Done!" });
        await checkUpdates(true);
        if ((action === "update_studio" && data.updated) || action === "hydrate_from_cloud") {
          window.setTimeout(() => window.location.reload(), 1800);
        }
      }
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof Error ? e.message : "Network error" });
    } finally {
      setBusyAction(null);
    }
  };

  const updatesCount =
    (status?.commitsBehind || 0) + (status?.outdatedIdleCompanions || 0);
  const hasUpdate = Boolean(status?.studioUpdateAvailable || (status?.outdatedIdleCompanions || 0) > 0);
  const isDark = variant === "dark";

  const pillClass = hasUpdate
    ? "border-[#C84B31] bg-[#C84B31] text-white hover:bg-[#AE3E26]"
    : isDark
      ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
      : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#C8A15A] hover:bg-[#FAF6EE]";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          checkUpdates(false);
        }}
        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${pillClass}`}
        title="Check for Local MovieTime Studio & Companion updates (connected to Cloud Studio)"
      >
        {checking ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : hasUpdate ? (
          <ArrowDownCircle className="h-3.5 w-3.5 animate-pulse" />
        ) : (
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
        )}
        <span>
          {hasUpdate
            ? `Update (${updatesCount || 1})`
            : status
              ? `v${status.localCompanionVersion}`
              : "Updates"}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-[#E5E2DA] bg-[#FBFBF9] text-[#161614] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E5E2DA] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#161614] text-[#F3D598]">
                  <Cloud className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#161614]">
                    MovieTime Studio &amp; Cloud Sync Center
                  </h2>
                  <p className="text-[11px] text-[#6E6B63]">
                    Connected to{" "}
                    <a
                      href={status?.cloudUrl || "https://studio.chroniclesofarda.com"}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#C84B31] underline-offset-2 hover:underline"
                    >
                      studio.chroniclesofarda.com
                    </a>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-[#6E6B63] hover:bg-[#EFECE6] hover:text-[#161614]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              {/* Cloud Connection Summary Bar */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#E5E2DA] bg-white p-3">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#8A877E]">
                    Cloud Studio
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold">
                    {status?.cloudConnected ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Connected</span>
                      </>
                    ) : (
                      <>
                        <CloudOff className="h-3.5 w-3.5 text-amber-600" />
                        <span className="text-amber-700">Offline</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5E2DA] bg-white p-3">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#8A877E]">
                    Companion Bundle
                  </div>
                  <div className="mt-1 font-mono font-semibold text-[#161614]">
                    v{status?.localCompanionVersion || "—"}
                    {status?.cloudCompanionVersion &&
                    status.cloudCompanionVersion !== status.localCompanionVersion ? (
                      <span className="ml-1 text-[#C84B31]">→ v{status.cloudCompanionVersion}</span>
                    ) : null}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5E2DA] bg-white p-3">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#8A877E]">
                    Cloud Launch Kit
                  </div>
                  <div className="mt-1 font-semibold text-[#161614]">
                    {status?.launchReadyCount != null
                      ? `${status.launchReadyCount}/${status.launchTotalCount} R2 Ready`
                      : status?.youtubeOAuthSynced
                        ? "YouTube OAuth OK"
                        : "Synced"}
                  </div>
                </div>
              </div>

              {/* Local MovieTime Studio Version Card */}
              <div className="rounded-lg border border-[#E5E2DA] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-[#161614]">
                      <span>Local MovieTime Studio ({status?.branch || "main"})</span>
                      {status?.commitsBehind ? (
                        <span className="rounded-full bg-[#C84B31]/15 px-2 py-0.5 text-[10px] font-semibold text-[#C84B31]">
                          {status.commitsBehind} update{status.commitsBehind > 1 ? "s" : ""} available
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Up to date
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#6E6B63]">
                      Current: {status?.localCommit.hash || "—"} · {status?.localCommit.subject || "Checking..."}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={checking || Boolean(busyAction)}
                      onClick={() => checkUpdates(false)}
                      className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#F6F5F1] px-2.5 py-1.5 text-[11px] font-medium text-[#161614] hover:border-[#161614] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${checking ? "animate-spin" : ""}`} />
                      Check
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => runAction("update_studio")}
                      className="flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
                    >
                      {busyAction === "update_studio" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ArrowDownCircle className="h-3 w-3 text-[#F3D598]" />
                      )}
                      {status?.commitsBehind ? "Update Studio Now" : "Pull & Sync"}
                    </button>
                  </div>
                </div>

                {status && status.incomingCommits.length > 0 && (
                  <div className="mt-3 rounded-md border border-[#E5E2DA] bg-[#F6F5F1] p-2.5">
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E6B63]">
                      Incoming Changes from origin/main
                    </div>
                    <ul className="space-y-0.5 font-mono text-[11px] text-[#161614]">
                      {status.incomingCommits.map((ln) => (
                        <li key={ln} className="truncate">
                          {ln}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Connected Companion GPU Fleet */}
              <div className="rounded-lg border border-[#E5E2DA] bg-white p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-semibold text-[#161614]">
                    <Cpu className="h-3.5 w-3.5 text-[#C84B31]" />
                    <span>Cloud-Linked GPU Companion Fleet</span>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || !status?.cloudConnected}
                    onClick={() => runAction("update_companions")}
                    className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#F6F5F1] px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#C8A15A] disabled:opacity-50"
                  >
                    {busyAction === "update_companions" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ArrowDownCircle className="h-3 w-3 text-[#C84B31]" />
                    )}
                    Update Idle Companions
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(status?.fleetWorkers || []).map((w) => (
                    <div
                      key={w.workerId}
                      className="flex items-center justify-between rounded-md border border-[#EFECE6] bg-[#FAF9F6] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#161614]">{w.workerName}</div>
                        <div className="truncate text-[10px] text-[#7A776E]">
                          {w.busy ? `Busy: ${w.activeJob || "Rendering"}` : `Idle · Last seen ${w.lastSeenAt}`}
                        </div>
                      </div>
                      <span
                        className={`ml-2 shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          w.needsUpdate
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        v{w.version} {w.needsUpdate ? "↑" : "✓"}
                      </span>
                    </div>
                  ))}
                  {(!status || status.fleetWorkers.length === 0) && (
                    <div className="text-[11px] text-[#8A877E]">No Cloud workers reported yet.</div>
                  )}
                </div>
              </div>

              {feedback && (
                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-[11px] font-medium ${
                    feedback.ok
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-red-300 bg-red-50 text-red-800"
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DA] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => runAction("sync_cloud")}
                    className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-50"
                  >
                    {busyAction === "sync_cloud" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Cloud className="h-3 w-3 text-[#C84B31]" />
                    )}
                    Sync Local → Cloud Studio
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || !status?.cloudConnected}
                    onClick={() => runAction("hydrate_from_cloud")}
                    className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#161614] hover:border-[#C8A15A] disabled:opacity-50"
                    title="Pull latest projects, episodes, unlocked cast & launch ledger from Cloud Studio"
                  >
                    {busyAction === "hydrate_from_cloud" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ArrowDownCircle className="h-3 w-3 text-emerald-600" />
                    )}
                    Pull Cloud State → Local DB
                  </button>
                </div>
                <a
                  href={status?.cloudUrl || "https://studio.chroniclesofarda.com"}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#C84B31] hover:underline"
                >
                  Open Cloud Studio <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
