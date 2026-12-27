"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Download, ArrowRight, Loader2 } from "lucide-react";
import {
  handoff,
  matchesShots,
  shotEdit,
  defaults,
  direction,
  type Direction,
  type PreviewAsset,
} from "@/lib/previz";
import { mediaUrl } from "@/lib/media-url";
import type { Shot, StudioStage } from "@/lib/types";

type Pass = { job: string; settings: Direction };
type Result = {
  state: string;
  durationSec?: number;
  video?: string;
  scene?: string;
  reused?: boolean;
  error?: string;
};

export function PrevizStage({
  project,
  episode,
  shots,
  navigate,
  sendToTimeline,
}: {
  sendToTimeline: (asset: PreviewAsset) => void;
  project: string;
  episode: string;
  shots: Shot[];
  navigate: (stage: StudioStage) => void;
}) {
  const key = "studio:previz:" + project + ":" + episode;
  const endpoint = "/api/projects/" + project + "/previz";
  const [settings, setSettings] = useState(defaults);
  const [passes, setPasses] = useState<Pass[]>([]);
  const [job, setJob] = useState("");
  const [result, setResult] = useState<Result>();
  const [astra, setAstra] = useState("Checking availability…");
  useEffect(() => {
    fetch(endpoint + "?astra=1")
      .then((r) => r.json())
      .then((data) => setAstra(data.status))
      .catch(() => setAstra("Unavailable"));
  }, [endpoint]);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const busy =
    sending || (!!job && !["Ready", "Failed"].includes(result?.state || ""));
  const edits = new Map(settings.edits?.map((edit) => [edit.id, edit]));
  function exportBrief() {
    const brief = {
      instructions:
        "Return only the plan object as JSON. Preserve episode and shot ids. Adjust settings and individual edits for the requested direction. Set camera to Storyboard for individual moves.",
      choices: {
        framing: shotEdit.shape.framing.options,
        move: shotEdit.shape.move.options,
        set: direction.shape.set.options,
        grade: direction.shape.grade.options,
        camera: direction.shape.camera.options,
        exposure: [-0.3, 0.3],
      },
      shots: shots.map((s) => ({
        id: s.id,
        number: s.shotNumber,
        duration: s.durationSec,
        action: s.actionPrompt,
      })),
      plan: {
        episode,
        settings: {
          ...settings,
          edits: shots.map(
            (s) =>
              edits.get(s.id) || {
                id: s.id,
                framing: s.shotType,
                move: s.cameraMove,
              },
          ),
        },
      },
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(brief, null, 2)], { type: "application/json" }),
    );
    link.download = "codex-brief.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function importPlan(file: File) {
    try {
      if (file.size > 2_000_000) throw Error();
      const plan = handoff.parse(JSON.parse(await file.text()));
      if (plan.episode !== episode || !matchesShots(plan.settings, shots))
        throw Error();
      setSettings(plan.settings);
      setMessage(
        "Plan loaded. Review the shot strip and finish settings before rendering.",
      );
    } catch {
      setMessage(
        "Invalid plan for this episode. Import only the plan object from the brief.",
      );
    }
  }
  let duration = 0;
  const cuts = shots.map((shot) => {
    const start = duration;
    duration += shot.durationSec;
    return { shot, start };
  });

  function select(pass: Pass) {
    setSettings(pass.settings);
    setResult(undefined);
    setJob(pass.job);
    setMessage("");
  }

  useEffect(() => {
    try {
      const history: Pass[] = JSON.parse(localStorage.getItem(key) || "[]");
      if (history.length && direction.safeParse(history[0].settings).success) {
        setPasses(history);
        select(history[0]);
      }
    } catch {
      setMessage("Local render history unavailable.");
    }
  }, [key]);

  useEffect(() => {
    if (!job) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(
          endpoint + "?job=" + encodeURIComponent(job),
          { cache: "no-store" },
        );
        const data = await response.json();
        if (stopped) return;
        if (!response.ok) throw Error(data.error);
        setResult(data);
        if (!["Ready", "Failed"].includes(data.state))
          timer = setTimeout(poll, 1800);
      } catch {
        if (!stopped)
          setResult({
            state: "Failed",
            error: "Cannot read this pass. Reselect it to retry.",
          });
      }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [endpoint, job]);

  async function submit(suggest: boolean) {
    setSending(true);
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episode,
          settings,
          note: suggest ? note : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (suggest) {
        setSettings(data.settings);
        setMessage(
          "Suggested by " +
            data.provider +
            ". Review the controls before rendering.",
        );
      } else {
        const pass = { job: data.job, settings };
        const history = [pass, ...passes].slice(0, 12);
        setPasses(history);
        select(pass);
        try {
          localStorage.setItem(key, JSON.stringify(history));
        } catch {
          setMessage("History could not be saved in this browser.");
        }
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl tracking-tight">
            3D screening room
          </h1>
          <p className="mt-1 text-sm opacity-75">
            Check staging, camera moves and timing before production. Silent
            stand-ins · 12 fps · up to six per shot.
          </p>
        </div>
        <button
          onClick={() => navigate("production")}
          className="flex items-center gap-2 rounded-lg border border-current/20 px-4 py-2 text-sm"
        >
          Production queue <ArrowRight size={16} />
        </button>
      </div>
      {!shots.length ? (
        <button
          className="w-full rounded-xl border border-dashed p-12 text-sm"
          onClick={() => navigate("storyboard")}
        >
          Open Storyboard to create shots for this episode →
        </button>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-3">
            <div className="overflow-hidden rounded-2xl bg-[#14191e] text-stone-100 shadow-lg">
              <div className="flex justify-between px-5 py-3 font-mono text-xs uppercase tracking-wider">
                <span className="text-orange-300">
                  {result?.state || "Preview"}
                </span>
                <span>
                  {shots.length} shots · {duration.toFixed(1)} s
                </span>
              </div>
              {result?.video ? (
                <video
                  ref={video}
                  className="aspect-video w-full bg-black object-contain"
                  controls
                  src={mediaUrl(result.video)}
                />
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center gap-4 bg-[radial-gradient(ellipse_at_center,#30434b,#101419)]">
                  {busy ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Box
                      size={46}
                      strokeWidth={1}
                      className="text-orange-200"
                    />
                  )}
                  <p className="max-w-sm px-4 text-center text-sm">
                    {result?.error ||
                      (busy
                        ? "Preparing your pass…"
                        : "Render the episode to review the cut.")}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4 px-5 py-3 text-xs">
                {result?.video && (
                  <a
                    className="flex items-center gap-2"
                    download
                    href={mediaUrl(result.video)}
                  >
                    <Download size={14} /> MP4
                  </a>
                )}
                {result?.scene && (
                  <a download href={mediaUrl(result.scene)}>
                    Editable Blender scene
                  </a>
                )}
                {result?.reused && (
                  <span className="text-teal-300">Reused 3D pass</span>
                )}
                {result?.video && (
                  <button
                    className="ml-auto"
                    onClick={() =>
                      sendToTimeline({
                        episode,
                        id: job,
                        name:
                          "3D pass · " +
                          passes.find((p) => p.job === job)?.settings.grade,
                        type: "video",
                        mediaPath: result.video!,
                        durationSec: result.durationSec || duration,
                      })
                    }
                  >
                    Send to timeline bin →
                  </button>
                )}
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {cuts.map(({ shot, start }) => (
                <button
                  key={shot.id}
                  disabled={!result?.video}
                  onClick={() => {
                    if (video.current) video.current.currentTime = start;
                  }}
                  className="min-w-36 rounded-lg border border-current/15 p-3 text-left text-xs enabled:hover:border-orange-500"
                >
                  <span className="font-mono opacity-65">
                    #{shot.shotNumber} · {start.toFixed(1)}s
                  </span>
                  <strong className="my-1 block">
                    {edits.get(shot.id)?.framing || shot.shotType}
                  </strong>
                  {settings.camera === "Storyboard"
                    ? edits.get(shot.id)?.move || shot.cameraMove
                    : settings.camera}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {passes.map((pass, i) => (
                <button
                  key={pass.job}
                  disabled={busy}
                  aria-pressed={job === pass.job}
                  className="rounded-full border border-current/20 px-3 py-1 text-xs aria-pressed:bg-[#a43f2a] aria-pressed:text-white"
                  onClick={() => select(pass)}
                >
                  Pass {passes.length - i} · {pass.settings.grade}
                </button>
              ))}
            </div>
          </div>
          <fieldset
            disabled={busy}
            className="space-y-4 rounded-2xl border border-current/15 p-5 text-sm"
          >
            <div className="rounded-xl bg-teal-700/10 p-4">
              <h2 className="font-semibold">Work with Codex</h2>
              <p className="my-2 text-xs leading-relaxed">
                Share the brief in chat. Bring the returned plan back here to
                preview changes.
              </p>
              <div className="flex flex-wrap gap-3 text-xs font-semibold underline">
                <button onClick={exportBrief}>Export brief</button>
                <label className="cursor-pointer focus-within:ring-2">
                  Import plan
                  <input
                    className="sr-only"
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void importPlan(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {!!edits.size && (
                <button
                  className="mt-2 text-xs"
                  onClick={() => setSettings({ ...settings, edits: undefined })}
                >
                  Clear {edits.size} shot overrides ×
                </button>
              )}
            </div>
            <h2 className="font-semibold">Stage & finish</h2>
            {(["set", "camera", "grade"] as const).map((field) => (
              <label
                key={field}
                className="flex items-center justify-between capitalize"
              >
                {field}
                <select
                  className="w-40 rounded-md border border-current/20 bg-transparent p-2"
                  value={settings[field]}
                  onChange={(e) =>
                    setSettings({ ...settings, [field]: e.target.value })
                  }
                >
                  {direction.shape[field].options.map((option) => (
                    <option className="bg-white text-black" key={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="block">
              Exposure · {settings.exposure.toFixed(2)}
              <input
                type="range"
                min="-.3"
                max=".3"
                step=".01"
                className="mt-2 w-full accent-[#c84b31]"
                value={settings.exposure}
                onChange={(e) =>
                  setSettings({ ...settings, exposure: Number(e.target.value) })
                }
              />
            </label>
            <div className="border-t border-current/10 pt-4">
              <strong>Astra 6.3 · Medium</strong>
              <p role="status" className="my-2 text-xs opacity-80">
                {astra}
              </p>
              <label>
                Direction
                <textarea
                  disabled={astra !== "Available"}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Cool the shadows and pull back slowly"
                  className="mt-2 w-full rounded-lg border border-current/20 p-2 text-xs"
                />
              </label>
              <button
                disabled={astra !== "Available" || !note.trim()}
                onClick={() => submit(true)}
                className="text-xs font-semibold underline disabled:opacity-50"
              >
                Suggest settings
              </button>
              {astra === "Available" && (
                <p className="mt-1 text-xs">
                  Shares this note, settings and excerpts from up to 24 shots
                  with Codex.
                </p>
              )}
            </div>
            <p aria-live="polite" className="text-xs">
              {message ||
                "Grade and exposure changes reuse the existing camera pass. Original footage stays intact."}
            </p>
            <button
              className="w-full rounded-lg bg-[#ae412b] py-3 font-semibold text-white disabled:opacity-60"
              onClick={() => submit(false)}
            >
              {busy ? "Working…" : "Render episode"}
            </button>
          </fieldset>
        </div>
      )}
    </section>
  );
}
