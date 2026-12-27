"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Save, X } from "lucide-react";
import type { DirectorShot, Take } from "@/lib/director";
import { motionGuide } from "@/lib/director-motion";
import { mediaUrl } from "@/lib/media-url";
import type { CharacterAsset, Shot } from "@/lib/types";
import { problem, timecode } from "./io";
import "./prompt-review.css";

type Props = {
  shots: DirectorShot[];
  sources: Shot[];
  takes: Take[];
  cast: CharacterAsset[];
  start: number;
  openMotion?: (index: number) => void;
  close: () => void;
  save: (shots: DirectorShot[]) => Promise<void>;
};

function approved(shot: DirectorShot) {
  return !!shot.prompt.trim() && shot.review?.approvedPrompt === shot.prompt.trim();
}

const limit = 2000;
const valid = (text: string) => !!text.trim() && text.length <= limit;

// Match the front-first ordering and project-local raster formats used by the renderer.
export function portraitPath(projectId: string, person?: CharacterAsset) {
  if (!person || person.projectId !== projectId) return;
  const file = person.referenceImages.front || person.referenceImages.threeQuarter;
  if (file?.startsWith(`projects/${projectId}/`) && !file.split("/").includes("..")
      && /\.(jpe?g|png|webp)$/i.test(file)) return file;
}

function CastMember({ person, projectId }: { person?: CharacterAsset; projectId: string }) {
  const path = portraitPath(projectId, person);
  const [failed, setFailed] = useState(false);
  return (
    <li>
      {path && !failed ? (
        <img alt={person?.name} src={mediaUrl(path)} onError={() => setFailed(true)} />
      ) : <span>Portrait unavailable</span>}
      {person?.name || "Unlinked character"}
    </li>
  );
}

export default function PromptReview({ shots, sources, takes, cast, start, openMotion, close, save }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [drafts, setDrafts] = useState(shots);
  const indices = drafts.flatMap((s, i) => s.review ? [i] : []);
  const [index, setIndex] = useState(() => indices.includes(start) ? start : indices[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const position = indices.indexOf(index);
  const count = indices.filter((i) => approved(drafts[i])).length;
  const dirty = indices.some((i) =>
    drafts[i].prompt !== shots[i].prompt ||
    drafts[i].review?.approvedPrompt !== shots[i].review?.approvedPrompt
  );
  const invalid = indices.find((i) => !valid(drafts[i].prompt));
  const shot = drafts[index];
  const review = shot?.review;
  const number = (i: number) => String(sources[i].shotNumber).padStart(2, "0");

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const reveal = () => selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    window.addEventListener("resize", reveal);
    return () => {
      window.removeEventListener("resize", reveal);
      modal.close();
    };
  }, []);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (body.current) body.current.scrollTop = 0;
  }, [index]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function dismiss() {
    if (!saving && (!dirty || window.confirm("Discard your unsaved prompt edits and approvals?"))) close();
  }
  async function commit() {
    if (!dirty || saving || invalid !== undefined) return;
    setSaving(true);
    setError("");
    try {
      await save(drafts);
    } catch (e) {
      setError(problem(e));
      setSaving(false);
    }
  }
  function change(prompt: string, approve = false) {
    if (!review) return;
    const updated = { ...review };
    if (approve && valid(prompt)) updated.approvedPrompt = prompt.trim();
    else delete updated.approvedPrompt;
    setDrafts(drafts.map((s, i) => i === index ? { ...s, prompt, review: updated } : s));
  }

  const offset = drafts.slice(0, index).reduce((sum, s) => sum + s.duration, 0);
  const take = takes.find((t) => t.id === review?.takeId && t.shotId === shot?.id);
  const video = take?.video;
  const native = take && motionGuide(sources[index], review, take)?.kind === "cpp";
  return (
    <dialog
      className="ds-review"
      aria-labelledby="ds-review-title"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <div className="ds-review-top">
        <h2 id="ds-review-title">Review prompts</h2>
        <span role="status">{count} of {indices.length} approved</span>
        <button aria-label="Close prompt review" disabled={saving} onClick={dismiss}><X size={18} /></button>
      </div>
      <div className="ds-review-nav" role="group" aria-label="Shot navigation">
        <button
          aria-label="Previous shot"
          disabled={position <= 0}
          onClick={() => setIndex(indices[position - 1])}
        ><ChevronLeft size={17} /></button>
        <div className="ds-review-strip">
          {indices.map((i) => (
            <button
              ref={i === index ? selected : undefined}
              key={drafts[i].id}
              className={approved(drafts[i]) ? "is-approved" : ""}
              tabIndex={i === index ? 0 : -1}
              aria-current={i === index ? "step" : undefined}
              aria-label={`Shot ${number(i)} · ${sources[i].actionPrompt} · ${approved(drafts[i]) ? "Approved" : "Draft"}`}
              title={sources[i].actionPrompt}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                const next = event.key === "ArrowRight" ? 1 : -1;
                if (indices[position + next] === undefined) return;
                setIndex(indices[position + next]);
                requestAnimationFrame(() => selected.current?.focus());
              }}
              onClick={() => setIndex(i)}
            >
              {number(i)}
              {approved(drafts[i]) && <Check size={10} strokeWidth={3} />}
            </button>
          ))}
        </div>
        <button
          aria-label="Next shot"
          disabled={position >= indices.length - 1}
          onClick={() => setIndex(indices[position + 1])}
        ><ChevronRight size={17} /></button>
      </div>
      {review && shot ? (
        <div className="ds-review-body" ref={body}>
          <div className="ds-review-subject" aria-live="polite">
            <h3><span>{number(index)}</span>{sources[index].actionPrompt}</h3>
            <span className="ds-review-time">
              {timecode(offset)} – {timecode(offset + shot.duration)} · {shot.duration}s
            </span>
          </div>
          <div className="ds-review-guides" key={shot.id}>
            <div className="ds-review-media">
              <figure>
                <figcaption>{native ? "C++" : "3D"} motion reference</figcaption>
                {video ? (
                  <video
                    controls
                    playsInline
                    muted
                    preload="none"
                    aria-label={`3D motion for shot ${number(index)}`}
                    poster={mediaUrl(review.still)}
                    src={mediaUrl(video)}
                  />
                ) : (
                  <img alt="3D camera frame" src={mediaUrl(review.still)} />
                )}
              </figure>
              {review.image && (
                <figure>
                  <figcaption>{review.imageLabel || "Visual reference"}</figcaption>
                  <img alt={review.imageLabel || "Visual reference"} src={mediaUrl(review.image)} />
                </figure>
              )}
            </div>
            {sources[index].characterIds.length > 0 && (
              <ol className="ds-review-cast" aria-label="Shot cast">
                {sources[index].characterIds.map((id, i) => (
                  <CastMember
                    key={id + i}
                    person={cast.find((c) => c.id === id)}
                    projectId={sources[index].projectId}
                  />
                ))}
              </ol>
            )}
          </div>
          <div className="ds-review-editor">
            <div className="ds-line">
              <label htmlFor="ds-prompt-text">Video prompt</label>
              <span className="ds-review-time">{shot.prompt.length} / {limit}</span>
            </div>
            <textarea
              key={shot.id}
              id="ds-prompt-text"
              value={shot.prompt}
              maxLength={limit}
              aria-invalid={!valid(shot.prompt)}
              aria-describedby="ds-review-change"
              disabled={saving}
              onChange={(e) => change(e.target.value)}
            />
            <p className="ds-review-note">{review.note}</p>
            <div className="ds-review-decision">
              <button
                aria-pressed={approved(shot)}
                disabled={saving || !valid(shot.prompt)}
                onClick={() => change(shot.prompt, !approved(shot))}
              >
                <Check size={15} />{approved(shot) ? "Undo approval" : "Approve prompt"}
              </button>
              {native && openMotion && (
                <button
                  disabled={saving || dirty}
                  title={dirty ? "Save the review to open this shot." : "Preview the clip, cast and full prompt without submitting."}
                  onClick={() => openMotion(index)}
                >
                  Inspect in Generate
                </button>
              )}
              <p id="ds-review-change">Editing the prompt clears its approval.</p>
            </div>
          </div>
        </div>
      ) : <p>No prompts to review.</p>}
      <div className="ds-review-bottom">
        <div>
          <p>Saving updates Studio only. Generating a video requires separate consent.</p>
          {invalid !== undefined && (
            <p role="alert">Shot {number(invalid)} needs a prompt between 1 and {limit} characters.</p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <button className="ds-accent" disabled={saving || !dirty || invalid !== undefined} onClick={commit}>
          <Save size={15} />{saving ? "Saving…" : "Save review"}
        </button>
      </div>
    </dialog>
  );
}
