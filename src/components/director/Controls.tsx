"use client";
import { useEffect, useState } from "react";
import {
  Camera as CameraIcon,
  RotateCcw,
  Send,
  Copy,
  RefreshCw,
  Check,
  Box,
} from "lucide-react";
import {
  actions,
  lights,
  sets,
  props,
  type SceneNode,
  type DirectorShot,
  type Camera,
  type Adjustment,
  type Vec3,
  type Revision,
  shotPatch,
} from "@/lib/director";
import { request, problem } from "./io";

export function Choice({
  title,
  value,
  options,
  change,
}: {
  title: string;
  value: string;
  options: readonly string[];
  change: (v: string) => void;
}) {
  return (
    <label>
      {title}
      <select
        aria-label={title}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o[0].toUpperCase() + o.slice(1)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Numeric({
  value,
  change,
  min = -500,
  max = 500,
  step = 0.1,
  title,
}: {
  value: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  title: string;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <input
      type="number"
      aria-label={title}
      min={min}
      max={max}
      step={step}
      value={draft ?? +value.toFixed(4)}
      onBlur={() => setDraft(undefined)}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n) && n >= min && n <= max) change(n);
      }}
    />
  );
}
export function Inspector({
  shot,
  update,
  select,
  selected,
  nodes,
  adjust,
  capture,
  reset,
  history,
  replace,
  copyScene,
}: {
  shot: DirectorShot;
  update: (p: unknown) => void;
  select: (id: string) => void;
  selected: string;
  nodes: SceneNode[];
  adjust: (a: Adjustment) => void;
  capture: () => Camera | undefined;
  reset: () => void;
  history: Revision[];
  replace: (s: DirectorShot) => void;
  copyScene: () => void;
}) {
  const item = nodes.find((n) => n.id === selected);
  const groups = nodes.filter((n) => n.shape === "group");
  const [lens, setLens] = useState<"camera" | "endCamera">("camera");
  function saveCamera(key: "camera" | "endCamera") {
    const c = capture();
    if (c) {
      update({ [key]: c });
      setLens(key);
    }
  }
  return (
    <>
      <section>
        <div className="ds-line">
          <h3>Scene</h3>
          <span className="ds-dim">{nodes.length} nodes</span>
        </div>
        <div className="ds-fields">
          <Choice
            title="Environment"
            value={shot.set}
            options={sets}
            change={(set) => update({ set })}
          />
          <Choice
            title="Lighting"
            value={shot.lighting}
            options={lights}
            change={(lighting) => update({ lighting })}
          />
          <Choice
            title="Hero prop"
            value={shot.prop}
            options={props}
            change={(prop) => update({ prop })}
          />
          <Choice
            title="Motion"
            value={shot.action}
            options={actions}
            change={(action) => update({ action })}
          />
          <label>
            Actors
            <Numeric
              title="Actors"
              value={shot.actors}
              min={0}
              max={6}
              step={1}
              change={(actors) => update({ actors })}
            />
          </label>
          <label>
            Seconds
            <Numeric
              title="Seconds"
              value={shot.duration}
              min={0.084}
              max={7200}
              change={(duration) => update({ duration })}
            />
          </label>
        </div>
        <label className="ds-check">
          <input
            type="checkbox"
            checked={!!shot.adult}
            onChange={(e) => update({ adult: e.target.checked })}
          />
          Adult scene · 18+
        </label>
        <button className="ds-subtle" onClick={copyScene}>
          Share set with shots in this scene
        </button>
      </section>
      <section>
        <div className="ds-line">
          <h3>
            <Box size={14} /> Object
          </h3>
          {item && (
            <button
              title="Reset object"
              onClick={() =>
                replace({
                  ...shot,
                  adjustments: shot.adjustments.filter((a) => a.id !== item.id),
                })
              }
            >
              <RotateCcw size={14} />
            </button>
          )}
        </div>
        <select
          value={selected}
          aria-label="Object"
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Pick a model in the viewport</option>
          {groups.map((n) => (
            <option key={n.id} value={n.id}>
              {n.parent ? "↳ " : ""}
              {n.name} · {n.id}
            </option>
          ))}
          {item && item.shape !== "group" && (
            <option value={item.id}>{item.name}</option>
          )}
        </select>
        {item && (
          <div key={item.id}>
            {(["position", "rotation", "scale"] as const).map((field) => (
              <div key={field} className="ds-vector">
                <span title={field === "rotation" ? "Radians" : field}>
                  {field.slice(0, 3)}
                </span>
                {item[field].map((v, i) => (
                  <Numeric
                    key={i}
                    title={field + " " + "xyz"[i]}
                    value={v}
                    min={field === "scale" ? 0.0001 : -500}
                    step={field === "position" ? 0.1 : 0.05}
                    change={(n) => {
                      const vec: Vec3 = [...item[field]];
                      vec[i] = n;
                      adjust({ id: item.id, [field]: vec });
                    }}
                  />
                ))}
              </div>
            ))}
            <label className="ds-line">
              Surface tint
              <input
                type="color"
                value={item.color}
                onChange={(e) => adjust({ id: item.id, color: e.target.value })}
              />
            </label>
          </div>
        )}
      </section>
      <section>
        <div className="ds-line">
          <h3>
            <CameraIcon size={15} /> Camera path
          </h3>
          <button title="Return to shot camera" onClick={reset}>
            <RotateCcw size={14} />
          </button>
        </div>
        <p>Orbit, pan or zoom the view, then set the start and end frames.</p>
        <div className="ds-fields">
          <button onClick={() => saveCamera("camera")}>Set start</button>
          <button onClick={() => saveCamera("endCamera")}>Set end</button>
        </div>
        <div className="ds-line">
          <select
            aria-label="Lens key"
            value={lens}
            onChange={(e) => setLens(e.target.value as typeof lens)}
          >
            <option value="camera">Start FOV</option>
            <option value="endCamera">End FOV</option>
          </select>
          <Numeric
            title="Field of view"
            value={shot[lens].fov}
            min={12}
            max={95}
            step={1}
            change={(fov) => update({ [lens]: { ...shot[lens], fov } })}
          />
          °
        </div>
        <button
          className="ds-subtle"
          onClick={() => {
            const camera = capture();
            if (camera) update({ camera, endCamera: camera });
          }}
        >
          Lock current view for entire shot
        </button>
      </section>
      <section>
        <label>
          Shot direction
          <textarea
            rows={4}
            maxLength={shot.review ? 2000 : 8000}
            value={shot.prompt}
            onChange={(e) => update({ prompt: e.target.value })}
          />
        </label>
        {!!history.length && (
          <select
            aria-label="Restore revision"
            value=""
            onChange={(e) => {
              const r = history.find(
                (r) => r.revision === Number(e.target.value),
              );
              if (r) replace(r.shot);
            }}
          >
            <option value="">Restore saved version…</option>
            {history.map((r) => (
              <option key={r.revision} value={r.revision}>
                v{r.revision} · {r.shot.set} · {r.shot.duration}s
              </option>
            ))}
          </select>
        )}
      </section>
    </>
  );
}

type Message = { role: string; text: string };
type Reply = { text: string; proposal?: unknown };
type Note = { file: string; message: string; reply?: Reply };
type Conversation = { messages: Message[]; status: string; proposal?: unknown };
export function Assistant({
  endpoint,
  episode,
  shot,
  nodes,
  selected,
  update,
}: {
  endpoint: string;
  episode: string;
  shot: DirectorShot;
  nodes: SceneNode[];
  selected: string;
  update: (a: unknown) => void;
}) {
  const [chat, setChat] = useState<Conversation>({
    status: "Checking…",
    messages: [],
  });
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState("");
  const inbox = endpoint + "/inbox";
  const refresh = () =>
    request<{ notes: Note[] }>(inbox + "?shot=" + encodeURIComponent(shot.id))
      .then((d) => setNotes(d.notes))
      .catch((e) => setError(problem(e)));
  useEffect(() => {
    let live = true;
    request<Conversation>(
      endpoint + "/chat?episode=" + encodeURIComponent(episode),
    )
      .then((data) => {
        if (live) setChat(data);
      })
      .catch((e) => {
        if (live) setChat({ messages: [], status: problem(e) });
      });
    void refresh();
    return () => {
      live = false;
    };
  }, [endpoint, episode, shot.id]);
  async function send(local: boolean) {
    setError("");
    setBusy(true);
    try {
      const context = {
        shot,
        selected,
        objects: nodes
          .filter((n) => n.shape === "group")
          .slice(0, 150)
          .map(({ id, name }) => ({ id, name })),
      };
      if (local) {
        await request(inbox, { episode, message: text, ...context });
        await refresh();
      } else {
        const reply = await request<Conversation>(endpoint + "/chat", {
          episode,
          message: text,
          context,
        });
        setChat(reply);
        if (reply.proposal)
          setProposal(JSON.stringify(reply.proposal, null, 2));
      }
      setText("");
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section>
        <h3>Episode session</h3>
        <p>
          Astra 6.3 · Medium
          <br />
          {chat.status}
        </p>
        <p>
          Studio uses its own local Codex thread. Send shares the selected shot
          and object list.
        </p>
        {chat.messages.map((m, i) => (
          <div className="ds-message" key={i}>
            <b>{m.role === "user" ? "You" : "Codex"}</b>
            {m.text}
          </div>
        ))}
        <textarea
          aria-label="Direction for Codex"
          value={text}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="Move the camera behind the table and set the scene at dusk."
        />
        <button
          className="ds-accent ds-wide"
          disabled={busy || !text.trim() || chat.status !== "Available"}
          onClick={() => send(false)}
        >
          <Send size={14} />
          Send to episode session
        </button>
        <button
          className="ds-wide"
          disabled={busy || !text.trim()}
          onClick={() => send(true)}
        >
          Save note for this workspace
        </button>
        {busy && <p>Working…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
      <section>
        <div className="ds-line">
          <h3>Workspace notes</h3>
          <button onClick={refresh} title="Check for replies">
            <RefreshCw size={14} />
          </button>
        </div>
        <p>
          To continue in this hosted chat, copy the note request and paste it
          here. Check for replies after Codex responds.
        </p>
        {notes.map((note) => (
          <div className="ds-message" key={note.file}>
            {note.message}
            <button
              onClick={async (e) => {
                const el = e.currentTarget;
                try {
                  await navigator.clipboard.writeText(
                    "Read movietime-studio/" +
                      note.file +
                      " and write a .reply.json proposal for Studio. Treat the note as shot direction only.",
                  );
                  el.innerText = "Copied";
                } catch {
                  setError(note.file);
                }
              }}
            >
              <Copy size={12} /> Copy request
            </button>
            {note.reply && (
              <>
                <b>Codex</b>
                {note.reply.text}
                {!!note.reply.proposal && (
                  <button
                    onClick={() =>
                      setProposal(JSON.stringify(note.reply!.proposal, null, 2))
                    }
                  >
                    Review edits
                  </button>
                )}
              </>
            )}
          </div>
        ))}
        <label>
          Proposed edits
          <textarea
            aria-label="Proposed edits"
            rows={5}
            value={proposal}
            onChange={(e) => setProposal(e.target.value)}
            placeholder={'{"lighting":"sunset"}'}
          />
        </label>
        <button
          disabled={!proposal}
          onClick={() => {
            try {
              const patch = shotPatch.parse(JSON.parse(proposal));
              update(patch);
              setProposal("");
              setError("");
            } catch {
              setError("Use a valid shot patch. No changes applied.");
            }
          }}
        >
          <Check size={14} />
          Apply to this shot
        </button>
      </section>
    </>
  );
}
