"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, CircleOff, Loader2, Power, RefreshCw } from "lucide-react";
import { DepartmentStrip } from "@/components/production/DepartmentStrip";
import { ThemeToggle } from "@/components/ui/StudioBrand";
import { StudioAppSidebar } from "@/components/ui/StudioAppSidebar";
import type { GpuWorkerRecord } from "@/app/api/workers/route";
import type { ColabRuntime, ColabStatus } from "@/lib/colab";
import type { ProductionBoard, ShotStep } from "@/lib/production-board";
import type { ConnectionItem, ConnectionState, StudioStatus } from "@/lib/studio-status";
import type { Episode, Project, ProjectBundle } from "@/lib/types";

const units = (n: number | undefined, digits = 0) =>
  (n ?? 0).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

function seenAt(iso: string): string {
  // Cloud Studio sends UTC without a zone.
  const utc = /^\d{4}-\d{2}-\d{2} [\d:.]+$/.test(iso) ? `${iso.replace(" ", "T")}Z` : iso;
  const d = new Date(utc);
  return iso && !Number.isNaN(d.getTime())
    ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "never";
}

const STATE_ICON: Record<ConnectionState, { Icon: typeof CheckCircle2; style: string; label: string }> = {
  ok: { Icon: CheckCircle2, style: "text-emerald-600", label: "Ready" },
  attention: { Icon: AlertTriangle, style: "text-amber-600", label: "Needs attention" },
  off: { Icon: CircleOff, style: "text-[#8A877E]", label: "Not available" },
};

function StatusRow({
  state,
  label,
  role,
  summary,
  fix,
  action,
}: Pick<ConnectionItem, "state" | "label" | "role" | "summary" | "fix"> & { action?: ReactNode }) {
  const { Icon, style, label: stateLabel } = STATE_ICON[state];
  return (
    <li className="flex items-start gap-3 border-t border-[#E5E2DA] py-3 first:border-t-0">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style}`} aria-label={stateLabel} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-[#161614]">{label}</div>
        <div className="text-xs text-[#5E5C55]">{role}</div>
        <div className="mt-1 break-words text-xs text-[#161614]">{summary}</div>
        {fix && <div className="mt-0.5 break-words text-xs text-[#5E5C55]">{fix}</div>}
      </div>
      {action}
    </li>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[#E5E2DA] bg-white p-5">
      <h2 className="mb-2 text-sm font-semibold text-[#161614]">{title}</h2>
      {children}
    </section>
  );
}

function ColabPanel({
  status,
  onRefresh,
  refreshing,
}: {
  status: ColabStatus | null;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const stop = async (runtime: ColabRuntime) => {
    setConfirming(null);
    setStopping(runtime.endpoint);
    setMessage(null);
    try {
      const res = await fetch("/api/colab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop", endpoint: runtime.endpoint }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      setMessage(
        data.ok
          ? { ok: true, text: `${runtime.hardware} stopped, and Colab confirmed it.` }
          : { ok: false, text: data.error || "The GPU could not be stopped." }
      );
    } catch {
      setMessage({ ok: false, text: "The studio did not answer. Check whether the GPU is still running." });
    }
    await onRefresh();
    setStopping(null);
  };

  const running = status?.activeCount ?? 0;
  const rate = status?.ratePerHour ?? 0;
  const headline = !status
    ? "Checking Colab"
    : status.state === "connected"
      ? running > 0
        ? `${running} GPU${running === 1 ? " is" : "s are"} running`
        : "Connected, nothing running"
      : status.state === "signed_out"
        ? "Signed out"
        : status.state === "not_installed"
          ? "Not installed on this computer"
          : "Not reachable right now";

  return (
    <section className="rounded-xl border border-[#E5E2DA] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#161614]">Google Colab</h2>
          <p className={`mt-1 font-editorial text-2xl ${running > 0 ? "text-[#C84B31]" : "text-[#161614]"}`}>{headline}</p>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Check now
        </button>
      </div>

      {status?.state === "connected" && (
        <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4">
          <div>
            <dt className="text-xs text-[#5E5C55]">Compute units left</dt>
            <dd className="font-mono text-2xl text-[#161614]">{units(Math.floor(status.balance ?? 0))}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#5E5C55]">Using now</dt>
            <dd className="font-mono text-2xl text-[#161614]">
              {units(rate, 2)} <span className="text-xs">per hour</span>
            </dd>
          </div>
          {rate > 0 && (
            <div>
              <dt className="text-xs text-[#5E5C55]">Lasts at this rate</dt>
              <dd className="font-mono text-2xl text-[#161614]">
                {units((status.balance ?? 0) / rate)} <span className="text-xs">hours</span>
              </dd>
            </div>
          )}
        </dl>
      )}

      {status?.state === "signed_out" && (
        <p className="mt-3 text-sm text-[#5E5C55]">
          In Terminal, run <code className="rounded bg-[#EFECE6] px-1.5 py-0.5 text-xs">colab sessions</code>, open the link
          it shows and paste the code back there.
        </p>
      )}
      {status?.state === "not_installed" && (
        <p className="mt-3 text-sm text-[#5E5C55]">
          Install Google&apos;s command-line tool with{" "}
          <code className="break-all rounded bg-[#EFECE6] px-1.5 py-0.5 text-xs">
            uv tool install --with truststore google-colab-cli
          </code>
          , then check again.
        </p>
      )}
      {status?.state === "unreachable" && (
        <p className="mt-3 text-sm text-[#5E5C55]">
          Google did not return the balance, so a GPU could still be on. Check the internet connection and try again.
        </p>
      )}

      {running > 0 && status?.runtimes === null && (
        <p className="mt-4 text-sm text-[#C84B31]">
          The list of running GPUs could not be read. You can stop them at colab.research.google.com.
        </p>
      )}
      {status?.runtimes && status.runtimes.length > 0 && (
        <ul className="mt-5">
          {status.runtimes.map((r) => (
            <li
              key={r.endpoint}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DA] py-3"
            >
              <div>
                <div className="text-sm font-semibold text-[#161614]">{r.hardware}</div>
                <div className="text-xs text-[#5E5C55]">
                  {r.startedByStudio
                    ? `Studio job ${r.name}. It shuts down by itself when the job ends.`
                    : "Not started by a studio job. It may be a notebook you have open."}
                </div>
              </div>
              {confirming === r.endpoint ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#161614]">
                  Unsaved work on it is lost.
                  <button
                    type="button"
                    onClick={() => void stop(r)}
                    className="rounded-md bg-[#C84B31] px-3 py-1.5 font-semibold text-white hover:bg-[#AE3D26]"
                  >
                    Stop this GPU
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 font-medium"
                  >
                    Keep it
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={stopping !== null}
                  onClick={() => setConfirming(r.endpoint)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5C9C2] bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:border-[#C84B31] disabled:opacity-60"
                >
                  {stopping === r.endpoint ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
                  {stopping === r.endpoint ? "Stopping" : "Stop"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="status" className={`mt-3 text-sm ${message.ok ? "text-emerald-700" : "text-[#C84B31]"}`}>
          {message.text}
        </p>
      )}
      {status && <p className="mt-4 text-xs text-[#5E5C55]">Checked {seenAt(status.checkedAt)}</p>}
    </section>
  );
}

interface Machine {
  name: string;
  detail: string;
  online: boolean;
  summary: string;
}

/** A computer that changed address is saved once per address, so keep only its latest entry. */
function mergeMachines(local: GpuWorkerRecord[], cloud: StudioStatus["cloudWorkers"]): Machine[] {
  const byName = new Map<string, Machine & { rank: number }>();
  const add = (m: Machine, lastSeen: string) => {
    const time = Date.parse(lastSeen) || 0;
    const rank = (m.online ? 1e15 : 0) + time;
    const known = byName.get(m.name);
    if (!known || rank > known.rank) byName.set(m.name, { ...m, rank });
  };
  const work = (busy?: boolean, job?: string | null) => (busy ? `Rendering${job ? `: ${job}` : ""}` : "Free");
  for (const w of cloud) {
    add(
      {
        name: w.name,
        detail: w.gpuName,
        online: w.online,
        summary: w.online ? `${work(w.busy, w.activeJob)}, reached through Cloud Studio` : `Offline, last seen ${seenAt(w.lastSeenAt)}`,
      },
      w.lastSeenAt
    );
  }
  for (const w of local) {
    const memory = w.vramTotalMb ? `, ${Math.round((w.vramFreeMb || 0) / 1024)} of ${Math.round(w.vramTotalMb / 1024)} GB memory free` : "";
    add(
      {
        name: w.name,
        detail: w.gpuName || "",
        online: Boolean(w.online),
        summary: w.online ? `${work(w.busy, w.activeJob)}${memory}` : `Offline, last seen ${seenAt(w.lastSeenAt)}`,
      },
      w.lastSeenAt
    );
  }
  return [...byName.values()].sort((a, b) => b.rank - a.rank);
}

const NEXT_TEXT: Array<[ShotStep, string, string]> = [
  ["retake", "shot to retake", "shots to retake"],
  ["review", "take to review", "takes to review"],
  ["take", "shot ready for a take", "shots ready for a take"],
  ["frame", "shot needs a frame", "shots need a frame"],
  ["sound", "approved shot needs voices", "approved shots need voices"],
];

function CallSheet({ projects }: { projects: Project[] }) {
  const router = useRouter();
  const [projectId, setProjectId] = useState("");
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodeId, setEpisodeId] = useState("");
  const [board, setBoard] = useState<ProductionBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const activeProject = projectId || projects[0]?.id || "";

  useEffect(() => {
    if (!activeProject) return;
    let cancelled = false;
    setFailed(false);
    fetch(`/api/projects/${activeProject}?slim=1`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((b: ProjectBundle) => {
        if (cancelled) return;
        setEpisodes(b.episodes);
        const saved = localStorage.getItem(`movietime_callsheet_${activeProject}`);
        const withShots = b.episodes.filter((e) => b.shots.some((s) => s.episodeId === e.id));
        const unfinished = withShots.find((e) => b.shots.some((s) => s.episodeId === e.id && s.status !== "ready"));
        const pick = b.episodes.find((e) => e.id === saved) || unfinished || withShots.at(-1) || b.episodes[0];
        setEpisodeId(pick?.id || "");
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProject]);

  useEffect(() => {
    if (!activeProject || !episodes.some((e) => e.id === episodeId)) return;
    let cancelled = false;
    setFailed(false);
    fetch(`/api/projects/${activeProject}/production-board?episodeId=${encodeURIComponent(episodeId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((b: ProductionBoard) => {
        if (!cancelled) setBoard(b);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProject, episodes, episodeId]);

  const shots = board?.episodeId === episodeId ? board.scenes.flatMap((s) => s.shots) : [];
  const todo = NEXT_TEXT.map(([step, one, many]) => {
    const n = shots.filter((s) => s.next === step).length;
    return n > 0 ? { step, text: `${n} ${n === 1 ? one : many}` } : null;
  }).filter((x) => x !== null);
  const openStage = (stage: string) => {
    // The project page restores its own last part, so tell it which one this is.
    router.push(`/projects/${activeProject}?stage=${stage}&episode=${encodeURIComponent(episodeId)}`);
  };

  if (projects.length === 0) return null;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-editorial text-xl text-[#161614]">Call sheet</h2>
        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 1 && (
            <select
              aria-label="Project"
              value={activeProject}
              onChange={(e) => {
                setEpisodes([]);
                setEpisodeId("");
                setProjectId(e.target.value);
              }}
              className="max-w-[220px] truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Part"
            value={episodeId}
            onChange={(e) => {
              setEpisodeId(e.target.value);
              localStorage.setItem(`movietime_callsheet_${activeProject}`, e.target.value);
            }}
            className="max-w-[260px] truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
          >
            {episodes.map((e) => (
              <option key={e.id} value={e.id}>
                Part {e.episodeNumber}: {e.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => openStage("board")}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE3D26]"
          >
            Open Production Board <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {failed && <p className="text-sm text-[#C84B31]">The call sheet could not be loaded. Check the project database below.</p>}
      {board?.episodeId === episodeId && (
        <>
          <DepartmentStrip departments={board.departments} onOpen={openStage} />
          <p className="text-sm text-[#5E5C55]">
            {shots.length === 0
              ? "This part has no shots yet."
              : todo.length === 0
                ? "Every shot in this part is approved, with its voices recorded."
                : `Next: ${todo.map((t) => t.text).join(", ")}.`}
          </p>
        </>
      )}
    </section>
  );
}

export default function ControlRoomPage() {
  const [colab, setColab] = useState<ColabStatus | null>(null);
  const [colabBusy, setColabBusy] = useState(false);
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [workers, setWorkers] = useState<GpuWorkerRecord[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [failed, setFailed] = useState(false);
  const [tests, setTests] = useState<Record<string, { ok: boolean; message: string } | "running">>({});

  const loadColab = useCallback(async (fresh: boolean) => {
    setColabBusy(true);
    try {
      const res = await fetch(`/api/colab${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setColab((await res.json()) as ColabStatus);
    } catch {
      setFailed(true);
    } finally {
      setColabBusy(false);
    }
  }, []);

  const loadRest = useCallback(async (fresh: boolean) => {
    setFailed(false);
    await Promise.all([
      fetch(`/api/studio-status${fresh ? "?fresh=1" : ""}`, { cache: "no-store" })
        .then(async (r) => (r.ok ? setStatus((await r.json()) as StudioStatus) : setFailed(true)))
        .catch(() => setFailed(true)),
      fetch("/api/workers", { cache: "no-store" })
        .then(async (r) => (r.ok ? setWorkers(((await r.json()) as { workers: GpuWorkerRecord[] }).workers) : setFailed(true)))
        .catch(() => setFailed(true)),
    ]);
  }, []);

  useEffect(() => {
    void loadColab(false);
    void loadRest(false);
    fetch("/api/projects", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setProjects(d?.projects || []))
      .catch(() => {});
    const whenVisible = (run: () => void) => () => {
      if (!document.hidden) run();
    };
    const colabTimer = setInterval(whenVisible(() => void loadColab(false)), 60_000);
    // This one starts every tool to read its version, so it runs less often.
    const restTimer = setInterval(whenVisible(() => void loadRest(false)), 300_000);
    return () => {
      clearInterval(colabTimer);
      clearInterval(restTimer);
    };
  }, [loadColab, loadRest]);

  const runTest = async (id: string) => {
    setTests((t) => ({ ...t, [id]: "running" }));
    try {
      const res = await fetch("/api/studio-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: id }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setTests((t) => ({ ...t, [id]: { ok: Boolean(data.ok), message: data.message || data.error || "No answer" } }));
    } catch {
      setTests((t) => ({ ...t, [id]: { ok: false, message: "The studio did not answer" } }));
    }
  };

  const machines = workers && mergeMachines(workers, status?.cloudWorkers || []);
  const waiting = (
    <p className="flex items-center gap-2 py-4 text-xs text-[#5E5C55]">
      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking
    </p>
  );

  return (
    <StudioAppSidebar activeNav="control-room" projects={projects}>
      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-editorial text-3xl text-[#161614]">Control Room</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void loadColab(true);
                void loadRest(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Check everything
            </button>
            <ThemeToggle compact />
          </div>
        </div>

        {failed && (
          <p role="alert" className="text-sm text-[#C84B31]">
            Some checks did not finish, so what you see may be old. Check everything again.
          </p>
        )}

        <ColabPanel status={colab} refreshing={colabBusy} onRefresh={() => loadColab(true)} />

        <CallSheet projects={projects} />

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="Render computers and cloud">
            {!machines || !status ? (
              waiting
            ) : (
              <ul>
                {machines.map((m) => (
                  <StatusRow key={m.name} state={m.online ? "ok" : "off"} label={m.name} role={m.detail} summary={m.summary} />
                ))}
                {machines.length === 0 && (
                  <StatusRow state="off" label="No render computer added" role="Frames and takes" summary="Add one from the GPU button on the home page" />
                )}
                <StatusRow {...status.cloud} />
              </ul>
            )}
          </Panel>

          <Panel title="Assistants on this computer">
            {!status ? (
              waiting
            ) : (
              <ul>
                {status.assistants.map((a) => {
                  const test = tests[a.id];
                  const result = test && test !== "running" ? test : null;
                  return (
                    <StatusRow
                      key={a.id}
                      {...a}
                      state={result ? (result.ok ? "ok" : "attention") : a.state}
                      summary={result ? result.message : a.summary}
                      fix={result?.ok ? undefined : a.fix}
                      action={
                        a.testable && (
                          <button
                            type="button"
                            disabled={test === "running"}
                            onClick={() => void runTest(a.id)}
                            title="Sends one short prompt with your plan"
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-60"
                          >
                            {test === "running" && <Loader2 className="h-3 w-3 animate-spin" />}
                            {test === "running" ? "Testing" : "Test"}
                          </button>
                        )
                      }
                    />
                  );
                })}
              </ul>
            )}
          </Panel>

          <div className="lg:col-span-2">
            <Panel title="Production tools">
              {!status ? (
                waiting
              ) : (
                <ul className="grid gap-x-10 sm:grid-cols-2 [&>li:nth-child(2)]:sm:border-t-0">
                  {status.tools.map((t) => (
                    <StatusRow key={t.id} {...t} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </main>
    </StudioAppSidebar>
  );
}
