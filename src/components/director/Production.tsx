"use client";
import { useEffect, useState } from "react";
import {
  Clapperboard,
  Download,
  ArrowRight,
  LoaderCircle,
  Settings2,
} from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import { motionGuide } from "@/lib/director-motion";
import { composeDirectorPrompt, isHeavyActionShot, planVivixSegments } from "@/lib/providers/vivix-plan";
import type { CharacterAsset, Shot } from "@/lib/types";
import { promptReady, type DirectorShot, type Take } from "@/lib/director";
import { problem, request, videoStill } from "./io";
import { Choice, Numeric } from "./Controls";
import { portraitPath } from "./PromptReview";

import Inventory from "./Inventory";
type Planner = { ready: boolean; model: string; reason: string };
type WorkerStatus = Status & {
  workerId: string;
  name: string;
  engine: string;
  loras: string[];
};
type Status = {
  ready: boolean;
  provider: string;
  model: string;
  reason: string;
  durationRule: string;
  castLimit: number;
};
export function Generate({
  motion,
  selectMotion,
  clipIssue,
  reviewPrompts,
  useFrame,
  onPrompt,
  shot,
  source,
  takes,
  endpoint,
  cast,
  frame,
  recapture,
  onSettings,
  accept,
  lock,
}: {
  motion: string;
  selectMotion: (id: string) => void;
  clipIssue: string;
  reviewPrompts: () => void;
  useFrame: (value: string) => void;
  onPrompt: (value: string) => void;
  shot: DirectorShot;
  takes: Take[];
  source: Shot;
  endpoint: string;
  cast: CharacterAsset[];
  frame: string;
  recapture: () => void;
  onSettings: () => void;
  accept: (take: Take) => void;
  lock: (v: boolean) => void;
}) {
  const [loadingStill, setLoadingStill] = useState(false);
  const [stillError, setStillError] = useState("");
  async function fromImage(path?: string) {
    if (!path) return;
    setLoadingStill(true);
    setAgreed(false);
    setStillError("");
    lock(true);
    try {
      const img = new Image();
      img.src = mediaUrl(path)!;
      await img.decode();
      useFrame(videoStill(img));
    } catch {
      setStillError("This image is unavailable. Try a 3D frame.");
    } finally {
      lock(false);
      setLoadingStill(false);
    }
  }
  const [studio, setStudio] = useState<Status>();
  const [route, setRoute] = useState("studio");
  const [workerId, setWorkerId] = useState("");
  const [workers, setWorkers] = useState<WorkerStatus[]>();
  const [lora, setLora] = useState("");
  const [planner, setPlanner] = useState<Planner>();
  const [planning, setPlanning] = useState(false);
  const [suggestion, setSuggestion] = useState("");
  const [adults, setAdults] = useState(false);
  const [approveText, setApproveText] = useState(false);
  const [planError, setPlanError] = useState("");
  const [refreshId, setRefreshId] = useState(0);
  const companion = route === "companion";
  const worker = companion
    ? workers?.find((w) => w.workerId === workerId)
    : undefined;
  const cfg = companion ? worker : studio;
  const castOK = !shot.adult || adults;
  const [prompt, setPrompt] = useState(shot.prompt.slice(0, 2000));
  const reviewed = promptReady(shot, prompt);
  const options = takes.flatMap((take) => {
    const guide = motionGuide(source, shot.review, take);
    return guide && (guide.kind === "cpp" || cfg?.provider === "vivix_w1") ? [guide] : [];
  });
  const selected = options.find((option) => option.take.id === motion);
  const cpp = selected?.kind === "cpp" ? selected : undefined;
  const [poster, setPoster] = useState<"loading" | "ready" | "failed">("loading");
  const [ids, setIds] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function resetApproval(keepGuide = false) {
    setAgreed(false);
    if (!keepGuide) selectMotion("");
    setIds([]);
    setLora("");
    setError("");
  }
  function edit(value: string) {
    setPrompt(value);
    setSuggestion("");
    setAgreed(false);
    setApproveText(false);
    setPlanError("");
  }
  useEffect(() => {
    let live = true;
    const fail = (e: unknown) => {
      if (live) setError(problem(e));
    };
    request<Planner>(endpoint + "/deepseek")
      .then((d) => {
        if (live) setPlanner(d);
      })
      .catch((e) => {
        if (live) setPlanError(problem(e));
      });
    if (companion) {
      request<{ workers: WorkerStatus[] }>(endpoint + "/generate?companion=1")
        .then(({ workers }) => {
          if (!live) return;
          setWorkers(workers);
          setWorkerId((id) =>
            workers.some((w) => w.workerId === id)
              ? id
              : workers[0]?.workerId || "",
          );
        })
        .catch(fail);
    } else
      request<Status>(endpoint + "/generate")
        .then((s) => {
          if (live) setStudio(s);
        })
        .catch(fail);
    return () => {
      live = false;
    };
  }, [endpoint, companion, refreshId]);
  function refresh(keepGuide = !!cpp) {
    resetApproval(keepGuide);
    setWorkers(undefined);
    setStudio(undefined);
    setPlanner(undefined);
    setApproveText(false);
    setRefreshId((n) => n + 1);
  }
  async function revise() {
    if (
      !approveText ||
      !planner?.ready ||
      !castOK ||
      planning ||
      !prompt.trim()
    )
      return;
    setPlanning(true);
    setPlanError("");
    lock(true);
    setAgreed(false);
    setSuggestion("");
    try {
      const result = await request<{ prompt: string }>(endpoint + "/deepseek", {
        episode: source.episodeId,
        shotId: shot.id,
        prompt,
        adult: !!shot.adult,
        adultsConfirmed: adults,
        confirm: true,
      });
      setSuggestion(result.prompt);
    } catch (e) {
      setPlanError(problem(e));
    } finally {
      setPlanning(false);
      lock(false);
      setApproveText(false);
    }
  }
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const refs = cast.flatMap((person) => {
    const path = portraitPath(source.projectId, person);
    return path ? [{ person, path }] : [];
  });
  const shotIds = source.characterIds;
  const shotPaths = shotIds.map((id) => refs.find((r) => r.person.id === id)?.path);
  const castIssue = shotIds.length > (cpp ? 4 : cfg?.castLimit || 0)
    ? "This shot has more characters than the provider supports."
    : new Set(shotIds).size !== shotIds.length
      ? "This shot has duplicate cast entries."
      : shotPaths.some((path) => !path || loaded[path] === false)
        ? "A shot portrait is missing or unavailable."
        : shotPaths.some((path) => path && !loaded[path])
          ? "Loading shot portraits…"
          : "";
  const requestedSeconds = cpp && planVivixSegments(shot.duration, {
    heavyAction: isHeavyActionShot(prompt),
  }).reduce((sum, length) => sum + length, 0);
  let providerPrompt = "";
  let promptIssue = "";
  if (cpp) {
    try {
      providerPrompt = composeDirectorPrompt(prompt, { portraitCount: shotIds.length, motion: true });
    } catch (e) {
      promptIssue = problem(e);
    }
  }
  const referenceIssue = motion && !selected
    ? "Choose an available motion reference."
    : cpp && shot.duration !== cpp.take.duration
      ? "The shot length differs from the C++ render. Match the duration or select a different guide."
      : cpp && poster !== "ready"
        ? poster === "failed" ? "The paired JPEG is unavailable." : "Loading the paired frame…"
        : cpp ? clipIssue || castIssue : "";
  const canApprove = !!cfg?.ready && !!(cpp || frame) && castOK && reviewed &&
    !referenceIssue && !promptIssue && (!motion || cfg.provider === "vivix_w1") &&
    shot.duration >= 1 && shot.duration <= 30;
  function chooseGuide(next: string) {
    setAgreed(false);
    setError("");
    setStillError("");
    if (cpp && !next) void fromImage(cpp.poster);
    if (cpp) setPoster("loading");
    selectMotion(next);
  }
  async function submit() {
    if (!cfg || !canApprove || !agreed || busy || planning) return;
    setBusy(true);
    lock(true);
    setError("");
    try {
      const result = await request<{ take: Take; warning?: string }>(
        endpoint + "/generate",
        {
          shotId: shot.id,
          prompt,
          provider: cfg.provider,
          model: cfg.model,
          workerId: worker?.workerId,
          lora: lora || undefined,
          adult: !!shot.adult,
          adultsConfirmed: adults,
          frame: cpp ? undefined : frame,
          confirm: true,
          durationSec: shot.duration,
          castIds: cpp ? shotIds : ids,
          motionTakeId: motion || undefined,
          cameraMove: source.cameraMove,
        },
      );
      if (result.warning) window.alert(result.warning);
      accept(result.take);
    } catch (e) {
      setError(problem(e));
    } finally {
      setAgreed(false);
      setBusy(false);
      lock(false);
    }
  }
  return (
    <fieldset disabled={busy || planning || loadingStill}>
      <section>
        <div className="ds-line">
          <h3>Video generation</h3>
          <span className="ds-dim">{shot.duration.toFixed(2)} s</span>
        </div>
        {shot.adult && (
          <label className="ds-check">
            <input
              type="checkbox"
              checked={adults}
              onChange={(e) => {
                setAdults(e.target.checked);
                setAgreed(false);
                setApproveText(false);
              }}
            />
            18+ scene · I confirm everyone depicted is an adult.
          </label>
        )}
        {!companion && options.length > 0 && (
          <label>
            Motion guide
            <select
              aria-label="Motion guide"
              value={motion}
              onChange={(e) => chooseGuide(e.target.value)}
            >
              <option value="">Camera still only</option>
              {options.map(({ take: t }) => (
                <option key={t.id} value={t.id}>
                  {t.id === shot.review?.takeId ? "3D guide · " : ""}{t.label} · {t.duration}s
                </option>
              ))}
            </select>
          </label>
        )}
        {cpp ? (
          <div className="ds-motion-pack">
            <div className="ds-line">
              <h3>C++ motion</h3>
              <span>{cpp.take.duration}s · {shotIds.length} {shotIds.length === 1 ? "portrait" : "portraits"}</span>
            </div>
            {shotIds.map((id, i) => {
              const person = cast.find((c) => c.id === id);
              const path = shotPaths[i];
              return (
                <div className="ds-motion-person" key={id + i}>
                  {path && (
                    <img alt={person?.name} src={mediaUrl(path)}
                      onLoad={() => setLoaded((s) => ({ ...s, [path]: true }))}
                      onError={() => {
                        setLoaded((s) => ({ ...s, [path]: false }));
                        setAgreed(false);
                      }}
                    />
                  )}
                  <div><strong>{person?.name ?? "Missing character"}</strong>
                    <small>Image {i + 1} · Character portrait</small>
                  </div>
                </div>
              );
            })}
            <div className="ds-motion-person">
              <img
                className="ds-motion-layout"
                src={mediaUrl(cpp.poster)}
                alt="Paired C++ layout frame"
                onLoad={() => setPoster("ready")}
                onError={() => { setPoster("failed"); setAgreed(false); }}
              />
              <div><strong>Layout frame</strong><small>Image {shotIds.length + 1} · Clean JPEG</small></div>
            </div>
            <p>{shotIds.length
              ? "The clip guides movement. Portraits follow the saved shot order and the JPEG guides framing."
              : "The clip guides movement. The JPEG sets the composition. No character portraits are attached."}</p>
            {requestedSeconds && requestedSeconds > shot.duration && (
              <p>Vivix W1 would generate {requestedSeconds}s. Trim {requestedSeconds - shot.duration}s in Finish to match the {shot.duration}s edit.</p>
            )}
          </div>
        ) : (
          <>
            <p>
              {frame
                ? "Review the exact JPEG and direction below before sending."
                : "Capture a frame from the 3D viewport."}
            </p>
            {frame && (
              <img
                className="ds-still"
                src={frame}
                alt="Proposed camera frame"
              />
            )}
            <button
              className="ds-wide"
              onClick={() => {
                recapture();
                setStillError("");
                setAgreed(false);
              }}
            >
              Capture current view
            </button>
            {shot.review && (
              <>
                <button className="ds-wide" onClick={() => fromImage(shot.review?.still)}>
                  Use clean 3D frame
                </button>
                {shot.review.image && (
                  <button className="ds-wide" onClick={() => fromImage(shot.review?.image)}>
                    Use {shot.review.imageLabel || "reference image"}
                  </button>
                )}
              </>
            )}
            {source.storyboardImagePath && (
              <button className="ds-wide" onClick={() => fromImage(source.storyboardImagePath)}>
                Use storyboard image
              </button>
            )}
          </>
        )}
        {referenceIssue && <p role="status">{referenceIssue}</p>}
        {stillError && <p role="alert">{stillError}</p>}
        <label>
          Direction
          <textarea
            aria-label="Direction"
            rows={5}
            value={prompt}
            maxLength={2000}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        {promptIssue && <p role="alert">{promptIssue}</p>}
        {providerPrompt && (
          <details className="ds-fold">
            <summary>Full Vivix W1 prompt · {providerPrompt.length}/2,000</summary>
            <p>{providerPrompt}</p>
          </details>
        )}
        {shot.review && (
          <>
            <p>{reviewed ? "Prompt approved. Review the frame and provider separately." :
                shot.prompt === prompt ? "Prompt awaiting review." : "Apply and save your changes before reviewing this prompt."}</p>
            <button className="ds-wide" disabled={shot.prompt !== prompt} onClick={reviewPrompts}>
              Review prompts
            </button>
          </>
        )}
        {shot.prompt.length > 2000 && (
          <p>
            The provider draft uses the first 2,000 characters. Applying it
            replaces the full direction.
          </p>
        )}
        {shot.prompt !== prompt && (
          <button className="ds-wide" onClick={() => onPrompt(prompt)}>
            Apply direction to shot
          </button>
        )}
        <details className="ds-fold" open={shot.adult || undefined}>
          <summary>Refine with DeepSeek</summary>
          <p>
            {planner?.ready
              ? planner.model +
                " · Sends only this text and the scene category for a suggested rewrite."
              : planner?.reason || "Checking configuration…"}
          </p>
          {planner?.ready && (
            <>
              <label className="ds-check">
                <input
                  type="checkbox"
                  checked={approveText}
                  disabled={!castOK}
                  onChange={(e) => setApproveText(e.target.checked)}
                />
                I approve sending the direction to DeepSeek and paying any text
                generation charges.
              </label>
              <button
                className="ds-wide"
                onClick={revise}
                disabled={!castOK || !approveText || !prompt.trim()}
              >
                {planning ? "Refining…" : "Suggest direction"}
              </button>
            </>
          )}
          {planError && <p role="alert">{planError}</p>}
          {suggestion && (
            <>
              <p>{suggestion}</p>
              <div className="ds-fields">
                <button onClick={() => setSuggestion("")}>Discard</button>
                <button className="ds-accent" onClick={() => edit(suggestion)}>
                  Use draft
                </button>
              </div>
            </>
          )}
        </details>
        {(shot.duration < 1 || shot.duration > 30) && (
          <p role="alert">Set the shot to 1–30 seconds before sending.</p>
        )}
      </section>
      <section>
        <div className="ds-line">
          <h3>Render with</h3>
          <button title="MCP & Models" onClick={onSettings}>
            <Settings2 size={15} />
          </button>
        </div>
        <select
          value={route}
          aria-label="Video renderer"
          onChange={(e) => {
            setRoute(e.target.value);
            refresh(false);
          }}
        >
          <option value="studio">Studio provider</option>
          <option value="companion">Companion</option>
        </select>
        {companion &&
          workers &&
          (!workers.length ? (
            <p>
              No Companion registered. Open the Companion menu in Studio to
              connect a worker.
            </p>
          ) : (
            <label>
              Worker
              <select
                value={workerId}
                onChange={(e) => {
                  resetApproval();
                  setWorkerId(e.target.value);
                }}
              >
                {workers.map((w) => (
                  <option key={w.workerId} value={w.workerId}>
                    {w.name} · {w.ready ? "Ready" : "Unavailable"}
                  </option>
                ))}
              </select>
            </label>
          ))}
        {cfg ? (
          <>
            <strong>
              {cfg.model || cfg.provider}
              {worker?.engine && " · " + worker.engine}
            </strong>
            <p>{cfg.reason || cfg.durationRule}</p>
          </>
        ) : (
          !error && (!companion || !workers) && <p>Checking settings…</p>
        )}
        {worker?.ready && (
          <label>
            Video LoRA
            <select
              aria-label="Video LoRA"
              value={lora}
              disabled={!worker.loras.length}
              onChange={(e) => {
                setLora(e.target.value);
                setAgreed(false);
              }}
            >
              <option value="">
                {worker.loras.length
                  ? "None"
                  : worker.engine === "diffusers"
                    ? "No adapters installed"
                    : "Requires Diffusers"}
              </option>
              {worker.loras.map((file) => (
                <option key={file} value={file}>
                  {file}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="ds-subtle" onClick={() => refresh()}>
          Refresh provider
        </button>
        {cpp && cfg && cfg.provider !== "vivix_w1" && (
          <p role="status">C++ motion with portraits requires Vivix W1. Choose it in MCP &amp; Models or select Camera still only.</p>
        )}
        {selected?.kind === "blender" && (
          <video className="ds-still" controls src={mediaUrl(selected.video)} />
        )}
        {selected && cfg?.provider === "vivix_w1" && (
          <p>Vivix uses {Math.min(14.5, selected.take.duration)}s of motion and charges a reference fee.</p>
        )}
        {!!cfg?.castLimit && !cpp && (
          <>
            <h3>Character references</h3>
            {shotIds.length > 0 && (
              <>
                <button
                  type="button"
                  className="ds-wide"
                  disabled={!!castIssue}
                  onClick={() => {
                    setIds([...shotIds]);
                    setAgreed(false);
                  }}
                >
                  Use shot cast
                </button>
                {castIssue && <p>{castIssue}</p>}
              </>
            )}
            {!refs.length && (
              <p>No front or three-quarter portraits in the cast library.</p>
            )}
            {refs.map(({ person: c, path }) => (
              <label key={c.id} className="ds-check">
                <input
                  type="checkbox"
                  checked={ids.includes(c.id)}
                  disabled={!loaded[path] || (!ids.includes(c.id) && ids.length >= cfg.castLimit)}
                  onChange={(e) => {
                    setIds(
                      e.target.checked
                        ? [...ids, c.id]
                        : ids.filter((id) => id !== c.id),
                    );
                    setAgreed(false);
                  }}
                />
                <img
                  width={42}
                  alt=""
                  src={mediaUrl(path)}
                  onLoad={() => setLoaded((s) => ({ ...s, [path]: true }))}
                  onError={() => {
                    setLoaded((s) => ({ ...s, [path]: false }));
                    if (ids.includes(c.id)) {
                      setIds((old) => old.filter((id) => id !== c.id));
                      setAgreed(false);
                    }
                  }}
                />
                {ids.includes(c.id) && `${ids.indexOf(c.id) + 1} · `}{c.name}
                {loaded[path] === false && " · Unavailable"}
              </label>
            ))}
          </>
        )}
        <label className="ds-check">
          <input
            type="checkbox"
            checked={agreed}
            disabled={!canApprove}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          {cpp
            ? "I approve sending this clip, layout frame, shot cast and direction to Vivix and paying its generation and reference charges."
            : companion
            ? "I approve sending this frame and direction to the selected worker with these settings."
            : "I approve sending this frame, direction and selected references to the provider and paying its generation charges."}
        </label>
        <button
          className="ds-wide ds-accent"
          disabled={!canApprove || !prompt.trim() || !agreed}
          onClick={submit}
        >
          {busy ? (
            <LoaderCircle className="animate-spin" size={14} />
          ) : (
            <Clapperboard size={14} />
          )}{" "}
          {busy ? "Waiting for video…" : "Generate one take"}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
      <Inventory endpoint={endpoint} />
    </fieldset>
  );
}

export function Finish({
  revise,
  episode,
  current,
  busy,
  render,
  send,
}: {
  revise: () => void;
  source: Shot;
  episode: string;
  current: Take;
  busy: boolean;
  render: (v: unknown) => void;
  send: (take: Take) => void;
}) {
  const [grade, setGrade] = useState("Neutral");
  const [brightness, setBrightness] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(current.duration);
  return (
    <>
      <section>
        <h3>Review take</h3>
        <p>
          {current.label} · {current.duration.toFixed(2)} s
        </p>
        {current.blend && (
          <a
            className="ds-button ds-wide"
            download
            href={mediaUrl(current.blend)}
          >
            <Download size={15} />
            Editable Blender scene
          </a>
        )}
        {current.video && (
          <>
            {current.shotId && (
              <button className="ds-wide" onClick={revise}>
                <Clapperboard size={14} />
                Revise from this frame
              </button>
            )}
            <a
              className="ds-button ds-wide"
              download
              href={mediaUrl(current.video)}
            >
              <Download size={15} />
              Download MP4
            </a>
            <button className="ds-accent ds-wide" onClick={() => send(current)}>
              Send to timeline bin <ArrowRight size={14} />
            </button>
          </>
        )}
      </section>
      {current.video && (
        <section>
          <h3>Render a revision</h3>
          <p>
            Trim and grade this take locally. Each render keeps the source
            available.
          </p>
          <Choice
            title="Color"
            value={grade}
            options={["Neutral", "Copper", "Moonrise", "Silver"]}
            change={setGrade}
          />
          <div className="ds-fields">
            <label>
              Trim in (s)
              <Numeric
                title="Trim in"
                value={start}
                change={setStart}
                min={0}
                max={current.duration}
              />
            </label>
            <label>
              Trim out (s)
              <Numeric
                title="Trim out"
                value={end}
                change={setEnd}
                min={0}
                max={current.duration}
              />
            </label>
            <label>
              Brightness
              <Numeric
                title="Brightness"
                value={brightness}
                min={-0.3}
                max={0.3}
                step={0.02}
                change={setBrightness}
              />
            </label>
            <label>
              Speed ×
              <Numeric
                title="Playback speed"
                value={speed}
                min={0.5}
                max={2}
                step={0.1}
                change={setSpeed}
              />
            </label>
          </div>
          <button
            className="ds-wide"
            disabled={busy || end - start < 0.1}
            onClick={() =>
              render({
                kind: "finish",
                episode,
                shotId: current.shotId,
                takeId: current.id || undefined,
                grade,
                brightness,
                speed,
                start,
                end,
              })
            }
          >
            Render revision · {Math.max(0, (end - start) / speed).toFixed(2)}s
          </button>
        </section>
      )}
    </>
  );
}
