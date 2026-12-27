"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Box,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Clapperboard,
  Download,
  FilePlus2,
  Focus,
  Grid3X3,
  LoaderCircle,
  Maximize,
  MessageSquare,
  Move3d,
  Orbit,
  Pause,
  Play,
  Rotate3d,
  Save,
  Scissors,
  SlidersHorizontal,
  Undo2,
  Redo2,
  X,
} from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import { motionGuide } from "@/lib/director-motion";
import type { PreviewAsset } from "@/lib/previz";
import type { ProjectBundle } from "@/lib/types";
import {
  directorShot,
  editShot,
  initialShot,
  applyEdits,
  worldKey,
  type DirectorShot,
  type Revision,
  type SceneNode,
  type Take,
  type Job,
} from "@/lib/director";
import { request, download, problem, timecode, videoStill } from "./io";
import Viewport, { type ViewHandle } from "./Viewport";
import { Assistant, Inspector } from "./Controls";
import { Finish, Generate } from "./Production";
import NewEpisode from "./NewEpisode";
import PromptReview from "./PromptReview";
import "./studio.css";

type Props = {
  startShot?: string;
  startFinish?: boolean;
  bundle: ProjectBundle;
  episode: string;
  exit: () => void;
  timeline: (asset?: PreviewAsset) => void;
  settings: () => void;
};
type Mode = "Stage" | "Generate" | "Finish";
const modes = [
  ["Stage", Box],
  ["Generate", Clapperboard],
  ["Finish", Scissors],
] as const;
const tools = [
  ["orbit", Orbit],
  ["translate", Move3d],
  ["rotate", Rotate3d],
  ["scale", Maximize],
] as const;
const empty: SceneNode[] = [];
type Saved = { revisions: Revision[]; takes: Take[]; job?: Job };
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export default function Studio({
  startShot,
  startFinish,
  bundle,
  episode,
  exit,
  timeline,
  settings,
}: Props) {
  const { project } = bundle;
  const endpoint = "/api/projects/" + project.id + "/director";
  const aspect =
    project.aspectRatio === "9:16"
      ? 9 / 16
      : project.aspectRatio === "2.39:1"
        ? 2.39
        : 16 / 9;
  const sources = useMemo(
    () =>
      bundle.shots
        .filter((s) => s.episodeId === episode)
        .sort((a, b) => a.shotNumber - b.shotNumber),
    [bundle, episode],
  );
  // The parent keys Studio by episode. A late refresh of unrelated timeline data
  // must not replace the artist’s working copy.
  const [initial] = useState(() =>
    sources.map((s) => {
      const scene = bundle.scenes.find((c) => c.id === s.sceneId);
      const location = bundle.locations.find(
        (l) => l.id === (s.locationId || scene?.locationId),
      );
      return initialShot(s, [scene?.heading, location?.name].join(" "));
    }),
  );
  const [versions, setVersions] = useState<Revision[]>([]);
  const [saved, setSaved] = useState(initial);
  const [plan, setPlan] = useState(initial);
  const [undo, setUndo] = useState<DirectorShot[][]>([]);
  const [redo, setRedo] = useState<DirectorShot[][]>([]);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      initial.findIndex((s) => s.id === startShot),
    ),
  );
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<Mode>(startFinish ? "Finish" : "Stage");
  const [selected, setSelected] = useState("");
  const [tool, setTool] = useState<(typeof tools)[number][0]>("orbit");
  const [guides, setGuides] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [showNew, setShowNew] = useState(!episode);
  const [showExport, setShowExport] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const reviewCount = plan.filter(s => s.review).length;
  function openReview() {
    if (dirty) {
      setMessage("Save your stage edits before reviewing the prompts.");
      return;
    }
    setPlaying(false);
    player.current?.pause();
    setShowLeft(false);
    setShowReview(true);
  }
  const [showLeft, setShowLeft] = useState(false);
  const [frame, setFrame] = useState("");
  const [motionId, setMotionId] = useState("");
  const [loadedMotion, setLoadedMotion] = useState("");
  const [failedMotion, setFailedMotion] = useState("");
  const [lock, setLock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!episode);
  const [message, setMessage] = useState("");
  const [job, setJob] = useState<Job>();
  const [takes, setTakes] = useState<Take[]>([]);
  const [takeId, setTakeId] = useState("");
  const [worlds, setWorlds] = useState<Record<string, SceneNode[]>>({});
  const player = useRef<HTMLVideoElement>(null);
  function reviseFromVideo() {
    const el = player.current;
    if (!el || el.readyState < 2 || el.seeking) {
      setMessage("Pause on a loaded frame to revise it.");
      return;
    }
    el.pause();
    try {
      setMotionId("");
      setFrame(videoStill(el));
      setMode("Generate");
      setMessage("Frame captured from the take. Review it before sending.");
    } catch (e) {
      report(e);
    }
  }
  const view = useRef<ViewHandle>(null);
  const shot = plan[index],
    source = sources[index];
  const duration = plan.reduce((sum, s) => sum + s.duration, 0);
  const elapsed =
    plan.slice(0, index).reduce((sum, s) => sum + s.duration, 0) +
    (shot?.duration || 0) * progress;
  const key = shot ? worldKey(shot) : "";
  const base = worlds[key] || empty;
  const nodes = useMemo(
    () => applyEdits(base, shot?.adjustments || []),
    [base, shot?.adjustments],
  );
  const dirty = plan.some((s, i) => s !== saved[i] && !same(s, saved[i]));
  const running = job?.state === "Building";
  const validTakes = takes.filter((t) => !t.shotId || t.shotId === shot?.id);
  function nativeGuideAt(i: number) {
    const review = plan[i]?.review;
    const take = review && takes.find((t) => t.id === review.takeId);
    if (!take || !sources[i]) return;
    const guide = motionGuide(sources[i], review, take);
    return guide?.kind === "cpp" ? guide : undefined;
  }
  const nativeGuide = nativeGuideAt(index);
  const monitor = mode === "Generate" && nativeGuide?.take.id === motionId
    ? nativeGuide : undefined;
  function selectMotion(id: string) {
    if (id !== motionId) {
      setLoadedMotion("");
      setFailedMotion("");
      setMotionId(id);
    }
  }
  const original: Take | undefined = source?.videoPath
    ? {
        id: "",
        shotId: source.id,
        label: "Storyboard source",
        duration: source.durationSec,
        video: source.videoPath,
        created: "",
      }
    : undefined;
  const current =
    validTakes.find((t) => t.id === takeId) ||
    original ||
    validTakes.find((t) => t.shotId === shot?.id) ||
    validTakes[0];
  const history = versions.filter((v) => v.shot.id === shot?.id);
  function guard() {
    return (
      !lock &&
      (!dirty || window.confirm("Leave without saving your 3D changes?"))
    );
  }
  function open(id: string) {
    window.location.assign(
      "/projects/" +
        project.id +
        "?stage=director&episode=" +
        encodeURIComponent(id),
    );
  }
  function change(next: DirectorShot[]) {
    setUndo((prev) => [...prev.slice(-49), plan]);
    setRedo([]);
    setPlan(next);
    setMessage("");
    setPlaying(false);
  }
  function replace(value: DirectorShot) {
    // Restoring an old direction must not silently approve it or remove a review.
    if (shot.review && (value.review !== shot.review || value.prompt !== shot.prompt)) {
      const review = { ...shot.review };
      if (value.prompt !== shot.prompt) delete review.approvedPrompt;
      value = { ...value, review };
    }
    change(plan.map((s) => (s.id === shot.id ? value : s)));
  }
  function update(patch: unknown) {
    try {
      const next = editShot(shot, patch);
      if (key !== worldKey(next)) setSelected("");
      replace(next);
    } catch {
      setMessage("Check the entered values. No edit was applied.");
    }
  }
  function copyScene() {
    change(
      plan.map((s, i) =>
        sources[i].sceneId === source.sceneId
          ? {
              ...s,
              set: shot.set,
              seed: shot.seed,
              lighting: shot.lighting,
              prop: shot.prop,
              actors: shot.actors,
              adjustments: shot.adjustments,
            }
          : s,
      ),
    );
    setMessage(
      "Set, actors, lighting and object positions shared. Camera paths and actions kept per shot.",
    );
  }
  function jump(i: number) {
    if (lock) return;
    setPlaying(false);
    setProgress(0);
    setIndex(i);
    setSelected("");
    setTakeId("");
    setFrame("");
    setShowLeft(false);
    setMessage("");
    if (mode === "Generate") {
      const next = monitor && nativeGuideAt(i);
      selectMotion(next?.take.id || "");
      if (!next) setMode("Stage");
    }
  }
  function capture(saveToPanel = true) {
    try {
      setPlaying(false);
      const image = view.current?.capture();
      if (!image) throw Error();
      if (saveToPanel) setFrame(image);
      return image;
    } catch {
      if (saveToPanel) setFrame("");
      setMessage("Wait for the 3D view to load before capturing.");
      return "";
    }
  }
  function addTake(take: Take) {
    setTakes((ts) => [take, ...ts.filter((t) => t.id !== take.id)]);
    setTakeId(take.id);
    if (take.shotId)
      setIndex((i) => {
        const target = plan.findIndex((s) => s.id === take.shotId);
        return target < 0 ? i : target;
      });
    setMode("Finish");
    setPlaying(false);
    setProgress(0);
  }
  function report(e: unknown) {
    setMessage(problem(e));
  }
  async function persist(next: DirectorShot[]) {
    setBusy(true);
    try {
      const changes = next
        .filter((s, i) => !same(s, saved[i]))
        .map((s) => ({
          shot: s,
          revision: versions.find((v) => v.shot.id === s.id)?.revision || 0,
        }));
      if (changes.length) await request(endpoint, { episode, changes });
      setVersions([
        ...changes.map((r) => ({ ...r, revision: r.revision + 1 })),
        ...versions,
      ]);
      setSaved(next);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    try {
      await persist(plan);
      setMessage("Scene revisions saved to Studio.");
    } catch (e) {
      report(e);
    }
  }
  async function saveReview(next: DirectorShot[]) {
    await persist(next);
    setPlan(next);
    setUndo([]);
    setRedo([]);
    setShowReview(false);
    setMessage("Prompt review saved. No generation requested.");
  }
  async function render(body: unknown) {
    setBusy(true);
    setPlaying(false);
    setShowExport(false);
    setMessage("");
    try {
      setJob(await request<Job>(endpoint + "/render", body));
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!episode) return;
    let live = true;
    request<Saved>(endpoint + "?episode=" + encodeURIComponent(episode))
      .then((data) => {
        if (!live) return;
        const populated = initial.map(
          (s) => data.revisions.find((v) => v.shot.id === s.id)?.shot || s,
        );
        setVersions(data.revisions);
        setTakes(data.takes);
        setPlan(populated);
        setSaved(populated);
        if (new URLSearchParams(window.location.search).get("mode") === "prompts" && populated.some(s => s.review))
          setShowReview(true);
        setJob(data.job);
        setReady(true);
      })
      .catch((e) => {
        if (live) report(e);
      });
    return () => {
      live = false;
    };
  }, [episode, endpoint, initial]);
  useEffect(() => {
    if (!dirty && !lock) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, lock]);
  useEffect(() => {
    if (!ready || !shot || showReview || monitor) return;
    let stop = false;
    async function load() {
      const unique = new Map([shot, ...plan].map((s) => [worldKey(s), s]));
      for (const [k, s] of unique) {
        if (stop) return;
        if (worlds[k]) continue;
        const { set, prop, actors, seed } = s;
        const data = await request<{ objects: SceneNode[] }>(endpoint, {
          world: { set, prop, actors, seed },
        });
        if (!stop) setWorlds((prev) => ({ ...prev, [k]: data.objects }));
      }
    }
    load().catch(report);
    return () => {
      stop = true;
    };
  }, [ready, key, endpoint, plan, showReview, monitor?.take.id]);
  useEffect(() => {
    if (!running || !job) return;
    let stop = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const result = await request<Job>(endpoint + "/render?job=" + job.id);
        if (stop) return;
        if (result.state === "Building") {
          timer = setTimeout(poll, 2300);
          return;
        }
        setJob(result);
        if (result.take) {
          setTakes((ts) => [
            result.take!,
            ...ts.filter((t) => t.id !== result.take!.id),
          ]);
          setMessage("Render ready in Finish.");
        }
        if (result.error) setMessage(result.error);
      } catch (e) {
        if (!stop) {
          report(e);
          timer = setTimeout(poll, 6000);
        }
      }
    };
    void poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [running, job, endpoint]);
  useEffect(() => {
    if (!playing || !nodes.length || lock) return;
    let raf = 0;
    const start = performance.now() - progress * shot.duration * 1000;
    function tick(now: number) {
      const f = (now - start) / (shot.duration * 1000);
      if (f >= 1) {
        if (index + 1 < plan.length) {
          setIndex(index + 1);
          setFrame("");
          setProgress(0);
          setSelected("");
          setTakeId("");
        } else {
          setPlaying(false);
          setProgress(1);
        }
      } else {
        setProgress(Math.max(0, f));
        raf = requestAnimationFrame(tick);
      }
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, shot, index, nodes.length, plan.length, lock]);
  const goTimeline = (t?: Take) => {
    if (guard())
      timeline(
        t?.video
          ? {
              episode,
              id: t.id || shot.id,
              name: t.label,
              mediaPath: t.video,
              type: "video",
              durationSec: t.duration,
            }
          : undefined,
      );
  };
  return (
    <div className="ds">
      {showReview && !!reviewCount && (
        <PromptReview shots={plan} sources={sources} takes={takes} cast={bundle.characters} start={index}
          openMotion={mode === "Generate" && !monitor ? undefined : (i) => {
            const next = nativeGuideAt(i);
            if (!next || lock) return;
            jump(i);
            selectMotion(next.take.id);
            setMode("Generate");
            setShowReview(false);
          }}
          close={() => setShowReview(false)} save={saveReview} />
      )}
      <header>
        <div className="ds-brand">
          <button
            title="Back to Studio"
            onClick={() => {
              if (guard()) exit();
            }}
          >
            <ArrowLeft size={17} />
          </button>
          <span className="ds-logo">
            <Box size={21} />
          </span>
          <div>
            <b>3D Studio</b>
            <small>{project.title}</small>
          </div>
        </div>
        <nav>
          {modes.map(([tab, Icon], i) => (
            <button
              key={tab}
              disabled={!ready || lock || !shot}
              aria-pressed={mode === tab}
              onClick={() => {
                setPlaying(false);
                if (tab === "Generate" && mode !== "Generate") {
                  selectMotion(nativeGuide?.take.id || "");
                  if (nativeGuide) setFrame("");
                  else if (mode === "Stage") capture();
                } else if (tab !== "Generate") selectMotion("");
                setMode(tab);
              }}
            >
              <Icon size={15} />
              <span>
                {i + 1} · {tab}
              </span>
            </button>
          ))}
        </nav>
        <div className="ds-actions">
          <button
            disabled={!undo.length || lock || mode !== "Stage"}
            title="Undo"
            onClick={() => {
              setRedo([...redo, plan]);
              setPlan(undo.at(-1)!);
              setUndo(undo.slice(0, -1));
            }}
          >
            <Undo2 size={15} />
          </button>
          <button
            disabled={!redo.length || lock || mode !== "Stage"}
            title="Redo"
            onClick={() => {
              setUndo([...undo, plan]);
              setPlan(redo.at(-1)!);
              setRedo(redo.slice(0, -1));
            }}
          >
            <Redo2 size={15} />
          </button>
          <button onClick={save} disabled={!ready || !dirty || busy || lock}>
            {dirty ? <Save size={15} /> : <Check size={15} />}
            {dirty ? "Save" : "Saved"}
          </button>
          <button
            className="ds-accent"
            disabled={busy || running || !ready || !shot || lock}
            onClick={() => setShowExport(true)}
          >
            {running ? (
              <LoaderCircle className="animate-spin" size={16} />
            ) : (
              <Download size={15} />
            )}
            {running ? "Rendering" : "Export"}
          </button>
        </div>
      </header>
      {message && (
        <div className="ds-toast" role="status">
          {message}
          {job?.take && message.startsWith("Render ready") && (
            <button
              disabled={lock}
              onClick={() => {
                addTake(job.take!);
                setMessage("");
              }}
            >
              View
            </button>
          )}
          <button aria-label="Dismiss" onClick={() => setMessage("")}>
            <X size={14} />
          </button>
        </div>
      )}
      <div className="ds-layout">
        <aside className={"ds-left " + (showLeft ? "ds-open" : "")}>
          <section>
            <div className="ds-line">
              <h3>Sequence</h3>
              <button
                title="New sequence"
                disabled={lock}
                onClick={() => {
                  if (guard()) setShowNew(true);
                }}
              >
                <FilePlus2 size={16} />
              </button>
            </div>
            <select
              aria-label="Episode"
              value={episode}
              onChange={(e) => {
                if (guard()) open(e.target.value);
              }}
            >
              {bundle.episodes.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.title}
                </option>
              ))}
            </select>
            {!!reviewCount && (
              <button className="ds-wide ds-accent" disabled={lock || busy} onClick={openReview}>
                <Clapperboard size={15} /> Review prompts ({reviewCount})
              </button>
            )}
          </section>
          <div className="ds-shots">
            {plan.map((s, i) => (
              <div key={s.id}>
                {sources[i - 1]?.sceneId !== sources[i].sceneId && (
                  <h4>
                    {bundle.scenes.find((c) => c.id === sources[i].sceneId)
                      ?.heading || "Scene"}
                  </h4>
                )}
                <button
                  disabled={lock}
                  aria-pressed={i === index}
                  onClick={() => jump(i)}
                >
                  <span className="ds-num">
                    {String(sources[i].shotNumber).padStart(2, "0")}
                  </span>
                  <span>
                    <b>
                      {s.adult && "18+ · "}
                      {s.set} · {s.action}
                    </b>
                    <small>{s.review ? sources[i].actionPrompt : s.prompt || sources[i].shotType}</small>
                  </span>
                  <small>{+s.duration.toFixed(2)}s</small>
                </button>
              </div>
            ))}
          </div>
          <section>
            <button
              className="ds-wide"
              onClick={() => goTimeline()}
              disabled={lock}
            >
              <Scissors size={15} /> Timeline & audio
            </button>
          </section>
        </aside>
        {!ready ? (
          <main className="ds-center">Loading revisions…</main>
        ) : !shot ? (
          <main className="ds-center">
            <button
              className="ds-accent"
              onClick={() => {
                if (guard()) setShowNew(true);
              }}
            >
              Write your first sequence
            </button>
          </main>
        ) : (
          <>
            <main className="ds-main">
              <div className="ds-tools">
                <button
                  className="ds-mobile"
                  onClick={() => setShowLeft(!showLeft)}
                >
                  Shots
                </button>
                {monitor ? (
                  <>
                    <h3>C++ motion reference</h3>
                    <div className="ds-spacer" />
                    <button title="Previous shot" disabled={!index || lock} onClick={() => jump(index - 1)}>
                      <ChevronLeft size={17} />
                    </button>
                    <span className="ds-dim">{index + 1} / {plan.length}</span>
                    <button title="Next shot" disabled={index >= plan.length - 1 || lock} onClick={() => jump(index + 1)}>
                      <ChevronRight size={17} />
                    </button>
                  </>
                ) : mode !== "Finish" ? (
                  <>
                    {tools.map(([name, Icon]) => (
                      <button
                        key={name}
                        title={name}
                        aria-pressed={tool === name}
                        onClick={() => setTool(name)}
                      >
                        <Icon size={16} />
                        <span>{name === "translate" ? "Move" : name}</span>
                      </button>
                    ))}
                    <div className="ds-spacer" />
                    <button
                      title="Composition guides"
                      aria-pressed={guides}
                      onClick={() => setGuides(!guides)}
                    >
                      <Grid3X3 size={16} />
                    </button>
                    <button
                      title="Reset view"
                      onClick={() => view.current?.reset()}
                    >
                      <Focus size={17} />
                    </button>
                    <button
                      title="Save clean frame"
                      disabled={lock}
                      onClick={() => {
                        const image = capture(false);
                        if (image)
                          download(image, "shot-" + source.shotNumber + ".jpg");
                      }}
                    >
                      <Camera size={16} />
                    </button>
                  </>
                ) : (
                  <>
                    <h3>Take monitor</h3>
                    <div className="ds-spacer" />
                    <button onClick={() => setMode("Stage")}>
                      Return to 3D
                    </button>
                  </>
                )}
              </div>
              <div className="ds-screen">
                {monitor ? (
                  <video
                    ref={player}
                    key={monitor.video}
                    aria-label={`C++ motion for shot ${source.shotNumber}`}
                    src={mediaUrl(monitor.video)}
                    poster={mediaUrl(monitor.poster)}
                    muted playsInline controls loop preload="metadata"
                    onLoadedMetadata={({ currentTarget: el }) => {
                      if (el.videoWidth && Math.abs(el.duration - monitor.take.duration) <= 1 / 24)
                        setLoadedMotion(monitor.take.id);
                      else setFailedMotion(monitor.take.id);
                    }}
                    onError={() => setFailedMotion(monitor.take.id)}
                  />
                ) : mode === "Finish" ? (
                  current?.video ? (
                    <video
                      ref={player}
                      key={current.video}
                      controls
                      src={mediaUrl(current.video)}
                    />
                  ) : (
                    <p>
                      {current?.blend
                        ? "Download the editable scene in Review take."
                        : "Export a preview or generate a take to review video."}
                    </p>
                  )
                ) : nodes.length ? (
                  <div
                    className="ds-canvas"
                    style={{
                      aspectRatio: aspect,
                      width: "min(100%, " + aspect * 100 + "cqh)",
                    }}
                  >
                    <Viewport
                      ref={view}
                      shot={shot}
                      nodes={nodes}
                      progress={progress}
                      selected={selected}
                      onSelect={(id) => {
                        setSelected(id);
                        setAssistant(false);
                      }}
                      onEdit={(a) => {
                        if (!lock) update({ adjustments: [a] });
                      }}
                      tool={tool}
                      guides={guides}
                      aspect={aspect}
                    />
                  </div>
                ) : (
                  <p>Building 3D world…</p>
                )}
              </div>
              <div className="ds-meta">
                <span>
                  <i /> {monitor ? "C++ clip" : mode === "Finish" ? "Review" : "C++ scene"} &nbsp; /
                  &nbsp;
                  {mode === "Finish" && current && !current.shotId
                    ? "Sequence"
                    : "Shot " + source.shotNumber}
                </span>
                <span>
                  {monitor ? source.actionPrompt : mode === "Finish"
                    ? current?.label
                    : tool === "orbit"
                      ? "Drag to orbit · Scroll to zoom"
                      : "Select an object, then drag an axis"}
                </span>
                <span>{project.aspectRatio}</span>
              </div>
              {mode !== "Finish" && !monitor && (
                <div className="ds-transport">
                  <button
                    title="Previous shot"
                    disabled={!index || lock}
                    onClick={() => jump(index - 1)}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    title={playing ? "Pause" : "Play sequence"}
                    disabled={lock}
                    onClick={() => {
                      if (
                        !playing &&
                        index === plan.length - 1 &&
                        progress >= 1
                      )
                        jump(0);
                      setPlaying(!playing);
                    }}
                  >
                    {playing ? <Pause size={17} /> : <Play size={17} />}
                  </button>
                  <button
                    title="Next shot"
                    disabled={index >= plan.length - 1 || lock}
                    onClick={() => jump(index + 1)}
                  >
                    <ChevronRight size={17} />
                  </button>
                  <span>{timecode(elapsed)}</span>
                  <input
                    aria-label="Shot playhead"
                    type="range"
                    min={0}
                    max={1}
                    step={0.001}
                    value={progress}
                    onChange={(e) => {
                      setPlaying(false);
                      setProgress(e.target.valueAsNumber);
                    }}
                  />
                  <span>{timecode(duration)}</span>
                </div>
              )}
              <div className="ds-reel">
                {plan.map((s, i) => (
                  <button
                    key={s.id}
                    disabled={lock}
                    style={{ flexGrow: s.duration }}
                    aria-pressed={i === index}
                    onClick={() => jump(i)}
                  >
                    <span>
                      {String(sources[i].shotNumber).padStart(2, "0")} · {s.set}
                    </span>
                    <small>
                      {sources[i].shotType} · {+s.duration.toFixed(2)}s
                    </small>
                    {i === index && (
                      <i style={{ left: progress * 100 + "%" }} />
                    )}
                  </button>
                ))}
              </div>
            </main>
            <aside className="ds-right">
              {mode === "Stage" ? (
                <>
                  <nav>
                    <button
                      aria-pressed={!assistant}
                      onClick={() => setAssistant(false)}
                    >
                      <SlidersHorizontal size={14} />
                      Inspector
                    </button>
                    <button
                      aria-pressed={assistant}
                      onClick={() => setAssistant(true)}
                    >
                      <MessageSquare size={14} />
                      Codex
                    </button>
                  </nav>
                  {assistant ? (
                    <Assistant
                      key={shot.id}
                      endpoint={endpoint}
                      episode={episode}
                      shot={shot}
                      nodes={nodes}
                      selected={selected}
                      update={update}
                    />
                  ) : (
                    <Inspector
                      key={shot.id}
                      shot={shot}
                      update={update}
                      replace={replace}
                      nodes={nodes}
                      select={setSelected}
                      selected={selected}
                      adjust={(a) => update({ adjustments: [a] })}
                      capture={() => view.current?.camera()}
                      reset={() => view.current?.reset()}
                      history={history}
                      copyScene={copyScene}
                    />
                  )}
                </>
              ) : mode === "Generate" ? (
                <Generate
                  motion={motionId}
                  selectMotion={selectMotion}
                  clipIssue={!monitor ? "" : failedMotion === motionId
                    ? "The C++ clip is unavailable or has changed. Check the saved render."
                    : loadedMotion !== motionId ? "Checking the C++ clip…" : ""}
                  reviewPrompts={openReview}
                  useFrame={setFrame}
                  onPrompt={(prompt) => update({ prompt })}
                  takes={takes}
                  key={shot.id + "/" + (history[0]?.revision ?? 0)}
                  endpoint={endpoint}
                  shot={shot}
                  source={source}
                  cast={bundle.characters}
                  frame={frame}
                  recapture={capture}
                  onSettings={settings}
                  accept={addTake}
                  lock={setLock}
                />
              ) : (
                <>
                  <section>
                    <h3>
                      <CirclePlay size={15} /> Versions
                    </h3>
                    {original && (
                      <button
                        className="ds-wide"
                        aria-pressed={current === original}
                        onClick={() => setTakeId("")}
                      >
                        Storyboard source
                      </button>
                    )}
                    {validTakes.map((t) => (
                      <button
                        className="ds-wide"
                        key={t.id}
                        aria-pressed={current?.id === t.id}
                        onClick={() => setTakeId(t.id)}
                      >
                        {t.label} · {new Date(t.created).toLocaleTimeString()}
                      </button>
                    ))}
                    {!current && <p>No takes yet for this shot.</p>}
                  </section>
                  {current && (
                    <Finish
                      revise={reviseFromVideo}
                      key={current.id + shot.id}
                      current={current}
                      source={source}
                      episode={episode}
                      render={render}
                      busy={running || busy}
                      send={goTimeline}
                    />
                  )}
                </>
              )}
            </aside>
          </>
        )}
      </div>
      {showNew && (
        <NewEpisode
          endpoint={endpoint}
          cancel={() => setShowNew(false)}
          open={open}
        />
      )}
      {showExport && (
        <div className="ds-shade">
          <div
            className="ds-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Export scene"
          >
            <div className="ds-line">
              <h2>Export 3D</h2>
              <button onClick={() => setShowExport(false)}>
                <X size={16} />
              </button>
            </div>
            <p>
              Export your current edits as an editable Blender scene. Add a
              12 fps Workbench preview or a 24 fps C++ Cinema render. Cinema
              uses more CPU and supports up to 120 seconds per pass. Keep
              Studio running during export.
            </p>
            <button
              className="ds-wide"
              onClick={() => {
                const href = URL.createObjectURL(
                  new Blob(
                    [JSON.stringify({ episode, shots: plan }, null, 2)],
                    { type: "application/json" },
                  ),
                );
                download(href, "direction.json");
                setTimeout(() => URL.revokeObjectURL(href), 1500);
              }}
            >
              Download editable shot plan
            </button>
            <label>
              Import a revised plan for this episode
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    if (file.size > 5000000) throw Error();
                    const data = JSON.parse(await file.text());
                    const checked = directorShot.array().parse(data.shots);
                    if (
                      data.episode !== episode ||
                      checked.length !== plan.length ||
                      checked.some((v, i) => v.id !== plan[i].id)
                    )
                      throw Error();
                    // Approval is local to the current review, never imported from a file.
                    for (const [i, s] of checked.entries()) {
                      if (!s.review && plan[i].review) s.review = { ...plan[i].review! };
                      if (s.review) delete s.review.approvedPrompt;
                    }
                    change(checked);
                    setSelected("");
                    setProgress(0);
                    setFrame("");
                    setShowExport(false);
                    setMode("Stage");
                  } catch {
                    setShowExport(false);
                    setMessage(
                      "Invalid plan. Check shot order, episode and camera values.",
                    );
                  }
                }}
              />
            </label>
            {[
              { name: "Selected shot", shots: [shot] },
              { name: "Sequence", shots: plan },
            ].map(({ name, shots }) => (
              <section key={name}>
                <h3>
                  {name} · {shots.length}{" "}
                  {shots.length === 1 ? "shot" : "shots"}
                </h3>
                {shots.length > 100 ? (
                  <p>Choose up to 100 shots per export.</p>
                ) : (
                  <div className="ds-fields">
                    <button
                      onClick={() =>
                        render({ kind: "scene", episode, shots, video: false })
                      }
                    >
                      Blender file
                    </button>
                    <button
                      className="ds-accent"
                      onClick={() =>
                        render({ kind: "scene", episode, shots, video: true })
                      }
                    >
                      Blender + MP4
                    </button>
                    <button
                      className="ds-accent"
                      style={{ gridColumn: "1 / -1" }}
                      disabled={shots.reduce((t, s) => t + s.duration, 0) > 120}
                      onClick={() =>
                        render({
                          kind: "scene",
                          episode,
                          shots,
                          video: true,
                          cinema: true,
                        })
                      }
                    >
                      Cinema MP4 · 24 fps
                    </button>
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
