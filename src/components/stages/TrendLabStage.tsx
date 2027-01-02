"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import { SCORE_PARTS, totalScore, type Purpose, type Review } from "@/lib/trend-lab-score";
import type { ChannelResult, OurVersion, Recipe, RecipeShot, Role, Technique } from "@/lib/trend-lab";
import type { TemplateView } from "@/lib/trend-templates";
import type { ReaderEngine } from "@/lib/trend-lab-reader";
import type { StudioStage } from "@/lib/types";
import { TrendAds } from "./TrendAds";
import { TrendChannels } from "./TrendChannels";
import { BUTTON, CARD, EngineSelect, FIELD, LABEL, PRIMARY, firstReady } from "./TrendLabParts";

interface Props {
  projectId: string;
  onNavigateStage: (stage: StudioStage) => void;
  onOpenSettings: () => void;
}

const TECHNIQUE: Record<Technique, string> = {
  image_to_video: "Image to video",
  text_to_video: "Text to video",
  start_end_frames: "Start and end frame",
  video_to_video: "AI over other footage",
  talking_avatar: "Talking avatar",
  "3d_guided": "Guided by a 3D scene",
  still_with_camera_move: "Still picture with a camera move",
  real_footage: "Real footage",
  motion_graphics: "Motion graphics",
  unclear: "Unclear",
};

/** How this studio would make a shot like that. */
const OUR_ROUTE: Record<Technique, string> = {
  image_to_video: "Shot Lab: paint a frame, then make a clip",
  text_to_video: "Shot Lab: paint a frame, then make a clip",
  start_end_frames: "Shot Lab makes clips from one frame. The episode pipeline can use a start and an end frame.",
  video_to_video: "Shot Lab: use our own footage as the layout or depth guide",
  talking_avatar: "The Vivix engine in the episode pipeline moves lips to speech. Shot Lab does not.",
  "3d_guided": "Shot Lab: add a 3D layout and a depth guide",
  still_with_camera_move: "Shot Lab: paint a frame, then make a clip with camera movement only",
  real_footage: "Shot Lab: add your own clip",
  motion_graphics: "Explainers & Shorts",
  unclear: "Shot Lab: paint a frame, then make a clip",
};

const ROLE_COLOR: Record<Role, string> = {
  hook: "#C84B31",
  setup: "#8A8677",
  build: "#B98A2F",
  turn: "#7A5AA6",
  reveal: "#2F7D6B",
  proof: "#3D6C9E",
  offer: "#A8527A",
  call_to_action: "#161614",
  ending: "#5E5C55",
  other: "#A9A598",
};
const roleName = (role: Role) => role.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const secs = (n: number) => `${n.toFixed(n < 10 ? 2 : 1)} s`;

/** One block per shot, as wide as the shot is long. Two bars with the same scale can be compared. */
function Rhythm({ label, starts, total, scale = total, roles }: { label: string; starts: number[]; total: number; scale?: number; roles?: Array<Role | null> }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] text-[#5E5C55]">
        <span className="font-semibold">{label}</span>
        <span>
          {starts.length} {starts.length === 1 ? "shot" : "shots"}, {secs(total)}
        </span>
      </div>
      <div className="flex h-7 gap-px overflow-hidden rounded" style={{ width: `${(total / scale) * 100}%` }} role="img" aria-label={`${label}: shots start at ${starts.map((s) => s.toFixed(1)).join(", ")} seconds`}>
        {starts.map((start, i) => {
          const role = roles?.[i];
          const width = (((starts[i + 1] ?? total) - start) / total) * 100;
          return (
            <div
              key={start}
              title={`Shot ${i + 1}, ${secs((starts[i + 1] ?? total) - start)}${role ? `, ${roleName(role)}` : ""}`}
              className="h-full min-w-px"
              style={{ width: `${width}%`, backgroundColor: role ? ROLE_COLOR[role] : "#A9A598" }}
            />
          );
        })}
      </div>
    </div>
  );
}

const startsOf = (shots: RecipeShot[]) => shots.map((s) => s.start);
const lengthOf = (shots: RecipeShot[]) => shots[shots.length - 1]?.end ?? 0;

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold text-[#5E5C55]">{label}</dt>
      <dd className={`mt-0.5 text-xs leading-relaxed ${value ? "text-[#161614]" : "text-[#8A8677]"}`}>{value || "Not read"}</dd>
    </div>
  );
}

function Shots({ recipe }: { recipe: Recipe }) {
  return (
    <ol className="divide-y divide-[#EFEDE6]">
      {recipe.shots.map((s) => (
        <li key={s.n} className="flex flex-col gap-3 py-3 md:flex-row">
          {s.strip && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl(s.strip)} alt={`Start, middle and end of shot ${s.n}`} loading="lazy" className={`w-full self-start rounded object-contain ${recipe.shape === "wide" ? "md:w-96" : "md:w-60"}`} />
          )}
          <div className="min-w-0 flex-1 space-y-1 text-xs leading-relaxed text-[#161614]">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Shot {s.n}</span>
              <span className="text-[#5E5C55]">
                {secs(s.start)} to {secs(s.end)}
              </span>
              {s.seen?.role && (
                <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white" style={{ backgroundColor: ROLE_COLOR[s.seen.role] }}>
                  {roleName(s.seen.role)}
                </span>
              )}
            </p>
            {s.seen ? (
              <>
                <p>{[s.seen.subject, s.seen.action].filter(Boolean).join(". ") || "The picture was not described."}</p>
                <p className="text-[#5E5C55]">{[s.seen.framing, s.seen.camera].filter(Boolean).join(", ") || "Framing and camera not read"}</p>
                {s.seen.onScreenText && <p>On screen: “{s.seen.onScreenText}”</p>}
                {s.seen.speech && <p>Spoken: “{s.seen.speech}”</p>}
                {s.seen.technique && (
                  <p className="text-[#5E5C55]">
                    Probably {TECHNIQUE[s.seen.technique].toLowerCase()}. Our route: {OUR_ROUTE[s.seen.technique]}
                  </p>
                )}
              </>
            ) : (
              <p className="text-[#8A8677]">Not described</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

const PURPOSE: Record<Purpose, string> = { views: "Keep people watching", ad: "Sell something" };
const EFFORT = { small: "Small fix: edit, text or sound", medium: "Redo a shot", large: "Redo several shots" } as const;
const partName = (id: string) => SCORE_PARTS.find((p) => p.id === id)?.label ?? "";

function PurposeSelect({ value, onChange }: { value: Purpose; onChange: (v: Purpose) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Purpose)} className={`${FIELD} mt-1 font-normal`}>
      {Object.entries(PURPOSE).map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </select>
  );
}

function ScoreCard({ review, shots }: { review: Review; shots: RecipeShot[] }) {
  const total = totalScore(review.parts);
  const judged = review.parts.filter((p) => p.score !== null).length;
  const shotAt = (at: number) => shots.find((s) => at >= s.start && at < s.end)?.n ?? shots[shots.length - 1]?.n;
  return (
    <section className={`${CARD} space-y-4`}>
      <div className="flex flex-wrap items-center gap-4">
        <p className="font-editorial text-4xl leading-none text-[#161614]">
          {total ?? "–"}
          <span className="text-base text-[#5E5C55]"> / 100</span>
        </p>
        <div className="min-w-0 flex-1 text-xs leading-relaxed text-[#5E5C55]">
          <h3 className="font-editorial text-lg text-[#161614]">Score</h3>
          <p>
            Judged by {review.engine === "gemini" ? "Gemini" : "Claude"} on how well it does this: {PURPOSE[review.purpose].toLowerCase()}.
            {judged < review.parts.length && ` Based on ${judged} of ${review.parts.length} parts.`} It is an opinion to compare versions with, not a forecast of views.
          </p>
        </div>
      </div>
      <ul className="space-y-2">
        {review.parts.map((p) => (
          <li key={p.id} className="grid grid-cols-[7rem_minmax(0,1fr)_2.5rem] items-center gap-x-3 text-xs">
            <span className="font-semibold text-[#161614]">{partName(p.id)}</span>
            <span className="h-2 overflow-hidden rounded bg-[#EFECE6]">
              <span className="block h-full rounded bg-[#C84B31]" style={{ width: `${(p.score ?? 0) * 10}%` }} />
            </span>
            <span className={`text-right ${p.score === null ? "text-[#5E5C55]" : "font-semibold text-[#161614]"}`}>{p.score ?? "–"}</span>
            <span className="col-span-2 col-start-2 leading-relaxed text-[#5E5C55]">{p.reason ?? "Not judged"}</span>
          </li>
        ))}
      </ul>
      {review.improvements.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-[#161614]">What to improve, most helpful first</h4>
          <ol className="mt-2 space-y-3">
            {review.improvements.map((x, i) => (
              <li key={i} className="flex gap-3 text-xs leading-relaxed">
                <span className="w-4 shrink-0 text-right font-semibold text-[#C84B31]">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[#161614]">{x.problem}</p>
                  <p className="font-semibold text-[#161614]">{x.fix}</p>
                  <p className="text-[#5E5C55]">
                    {[x.at !== null ? `At ${secs(x.at)}, shot ${shotAt(x.at)}` : "Whole video", x.part && partName(x.part), x.effort && EFFORT[x.effort]].filter(Boolean).join(". ")}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      {review.strengths.length > 0 && (
        <div className="text-xs leading-relaxed text-[#161614]">
          <h4 className="text-sm font-semibold">Keep</h4>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {review.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

type Answer = { ok: boolean; recipe?: string };
type Send = (body: Record<string, unknown>) => Promise<Answer>;

function OurVersions({ recipe, projectId, readers, send, onNavigateStage }: { recipe: Recipe; projectId: string; readers: ReaderEngine[]; send: Send; onNavigateStage: Props["onNavigateStage"] }) {
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [engine, setEngine] = useState(firstReady(readers));
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = recipe.ours.some((o) => o.status === "working");
  const act = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    const answer = await send({ recipe: recipe.id, ...body });
    setBusy(null);
    return answer.ok;
  };
  const open = (film: string) => {
    localStorage.setItem(`movietime_shot_lab_${projectId}`, film);
    onNavigateStage("shot_lab");
  };
  const row = (o: OurVersion) => (
    <li key={o.id} className="space-y-3 border-t border-[#EFEDE6] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#161614]">{o.title}</p>
          <p className="text-xs text-[#5E5C55]">{o.idea}</p>
        </div>
        {o.status === "working" && (
          <span className="flex items-center gap-1.5 text-xs text-[#5E5C55]">
            <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" /> Writing the shot list
          </span>
        )}
        {o.status === "ready" && o.film && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy === o.id} onClick={() => act(o.id, { action: "measure", version: o.id })} className={BUTTON}>
              {busy === o.id && <Loader2 className="h-3 w-3 animate-spin" />} Compare the rhythm
            </button>
            <button type="button" disabled={busy === o.id} onClick={() => act(o.id, { action: "score_ours", version: o.id, engine })} className={BUTTON}>
              Score our film
            </button>
            <button type="button" onClick={() => open(o.film!)} className={PRIMARY}>
              Open in Shot Lab <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
      {o.error && <p className="text-xs text-[#9E2A1C]">{o.error}</p>}
      {o.status === "ready" && !o.written && <p className="text-xs text-[#5E5C55]">Only the timing was carried over. Describe each shot in the Shot Lab.</p>}
      {o.finished && (
        <div className="space-y-2">
          <Rhythm label="Theirs" starts={startsOf(recipe.shots)} total={lengthOf(recipe.shots)} scale={Math.max(lengthOf(recipe.shots), o.finished.durationSec)} />
          <Rhythm label={`Ours, ${o.finished.file}`} starts={[0, ...o.finished.cuts]} total={o.finished.durationSec} scale={Math.max(lengthOf(recipe.shots), o.finished.durationSec)} />
        </div>
      )}
    </li>
  );
  return (
    <section className={`${CARD} space-y-3`}>
      <div>
        <h3 className="font-editorial text-lg text-[#161614]">Make ours</h3>
        <p className="text-xs leading-relaxed text-[#5E5C55]">
          Our version keeps the rhythm, shot roles, framing and camera moves. The story, people, places and words are new: they are not passed on from the original.
        </p>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act("make", { action: "make", title, idea, engine })) {
            setTitle("");
            setIdea("");
          }
        }}
      >
        <label className={LABEL}>
          Name
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={`${FIELD} mt-1 font-normal`} />
        </label>
        <label className={LABEL}>
          Who writes the shots
          <EngineSelect readers={readers} value={engine} onChange={setEngine} none="Nobody, carry over the timing only" />
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
          What is our version about?
          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="A lighthouse keeper finds the light answering back"
            className={`${FIELD} mt-1 font-normal leading-relaxed`}
          />
        </label>
        <div>
          <button type="submit" disabled={busy === "make" || waiting || !title.trim() || !idea.trim()} className={PRIMARY}>
            {busy === "make" && <Loader2 className="h-3 w-3 animate-spin" />} Make the shot list
          </button>
        </div>
      </form>
      {recipe.ours.length > 0 && <ul className="space-y-3">{recipe.ours.map(row)}</ul>}
    </section>
  );
}

function Templates({ templates, projectId, readers, send, onNavigateStage }: { templates: TemplateView[]; projectId: string; readers: ReaderEngine[]; send: Send; onNavigateStage: Props["onNavigateStage"] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const t = templates.find((x) => x.id === openId) ?? templates[0];
  const roles = [...new Set(t.shots.flatMap((s) => (s.seen?.role ? [s.seen.role] : [])))];
  const group = (label: string, list: TemplateView[]) =>
    list.length > 0 && (
      <div className="space-y-1">
        <h3 className="px-2 text-[11px] font-semibold text-[#5E5C55]">{label}</h3>
        {list.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-current={x.id === t.id}
            onClick={() => setOpenId(x.id)}
            className={`block w-full rounded-md px-2 py-1.5 text-left text-xs ${x.id === t.id ? "bg-[#EFECE6] text-[#161614]" : "text-[#5E5C55] hover:text-[#161614]"}`}
          >
            <span className="block font-semibold">{x.title}</span>
            <span>
              {x.shots.length} shots, {secs(lengthOf(x.shots))}
            </span>
          </button>
        ))}
      </div>
    );
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav aria-label="Templates" className={`${CARD} space-y-4`}>
        {group("Saved from videos", templates.filter((x) => !x.starter))}
        {group("Starters", templates.filter((x) => x.starter))}
      </nav>
      <div className="min-w-0 space-y-4">
        <section className={`${CARD} space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-editorial text-xl text-[#161614]">{t.title}</h2>
              <p className="max-w-xl text-xs leading-relaxed text-[#5E5C55]">{t.about}</p>
            </div>
            {!t.starter && (
              <button type="button" onBlur={() => setSure(false)} onClick={() => (sure ? void send({ action: "delete", recipe: t.id }) : setSure(true))} className={BUTTON}>
                <Trash2 className="h-3 w-3" /> {sure ? "Delete for good?" : "Delete"}
              </button>
            )}
          </div>
          <p className="text-xs leading-relaxed text-[#161614]">
            {t.source.result
              ? `The video it came from got ${didWell(t.source.result)}.`
              : t.starter
                ? "A starting point. It has not been proven on a channel yet, so compare it with what your channels show."
                : "How the original did is not known."}
          </p>
          <Rhythm label="Rhythm" starts={startsOf(t.shots)} total={lengthOf(t.shots)} roles={t.shots.map((s) => s.seen?.role ?? null)} />
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5E5C55]">
            {roles.map((role) => (
              <span key={role} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: ROLE_COLOR[role] }} /> {roleName(role)}
              </span>
            ))}
          </p>
          <ol className="divide-y divide-[#EFEDE6] border-t border-[#EFEDE6]">
            {t.shots.map((s) => (
              <li key={s.n} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-1.5 text-xs">
                <span className="tabular-nums text-[#5E5C55]">{secs(s.end - s.start)}</span>
                <span className="text-[#161614]">
                  {s.job ?? (s.seen?.role ? roleName(s.seen.role) : "Shot")}
                  <span className="text-[#5E5C55]">{[s.seen?.framing, s.seen?.camera].filter(Boolean).map((x) => `, ${x}`)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <OurVersions key={t.id} recipe={t} projectId={projectId} readers={readers} send={send} onNavigateStage={onNavigateStage} />
      </div>
    </div>
  );
}

const didWell = (r: ChannelResult) => `${r.times.toFixed(1)} times the usual views of ${r.channel} (${r.views.toLocaleString("en")} views)`;

function SaveTemplate({ recipe, send }: { recipe: Recipe; send: Send }) {
  const [name, setName] = useState(recipe.title);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaved((await send({ action: "save_template", recipe: recipe.id, title: name })).ok);
      }}
    >
      <label className={`${LABEL} w-56`}>
        Save the build as a template
        <input value={name} onChange={(e) => (setName(e.target.value), setSaved(false))} maxLength={120} className={`${FIELD} mt-1 font-normal`} />
      </label>
      <button type="submit" disabled={!name.trim() || saved} className={BUTTON}>
        {saved ? "Saved under Templates" : "Save"}
      </button>
    </form>
  );
}

function RecipeView({ recipe, projectId, readers, send, onNavigateStage }: { recipe: Recipe; projectId: string; readers: ReaderEngine[]; send: Send; onNavigateStage: Props["onNavigateStage"] }) {
  const r = recipe.reading;
  const m = recipe.measured;
  const [engine, setEngine] = useState(firstReady(readers));
  const [purpose, setPurpose] = useState<Purpose>(recipe.review?.purpose ?? "views");
  const [sure, setSure] = useState(false);
  const roles = [...new Set(recipe.shots.flatMap((s) => (s.seen?.role ? [s.seen.role] : [])))];
  const total = lengthOf(recipe.shots);
  const beat = m?.tempoBpm ? `About ${m.tempoBpm}${m.tempoBpm < 95 ? ` or ${m.tempoBpm * 2}` : ""} beats a minute` : null;
  return (
    <div className="space-y-4">
      <section className={`${CARD} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-editorial text-xl text-[#161614]">{recipe.title}</h2>
            <p className="text-xs text-[#5E5C55]">
              {m
                ? [`${m.width} x ${m.height}`, `${m.fps} frames a second`, m.loudnessLufs !== null && `${m.loudnessLufs} LUFS`, beat].filter(Boolean).join(", ")
                : "Watched from the link"}
            </p>
            {recipe.source.result && <p className="text-xs text-[#161614]">Got {didWell(recipe.source.result)}.</p>}
          </div>
          <div className="flex gap-2">
            {recipe.source.url && /^https?:/.test(recipe.source.url) && (
              <a href={recipe.source.url} target="_blank" rel="noreferrer" className={BUTTON}>
                <ExternalLink className="h-3 w-3" /> Original
              </a>
            )}
            <button
              type="button"
              disabled={recipe.status === "working"}
              onBlur={() => setSure(false)}
              onClick={() => (sure ? void send({ action: "delete", recipe: recipe.id }) : setSure(true))}
              className={BUTTON}
            >
              <Trash2 className="h-3 w-3" /> {sure ? "Delete for good?" : "Delete"}
            </button>
          </div>
        </div>

        {recipe.status === "working" && (
          <p className="flex items-center gap-2 text-sm text-[#161614]">
            <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" /> {recipe.step}
          </p>
        )}
        {recipe.error && <p className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">{recipe.error}</p>}

        {recipe.shots.length > 0 && (
          <div className="space-y-2">
            <Rhythm label="Rhythm" starts={startsOf(recipe.shots)} total={total} roles={recipe.shots.map((s) => s.seen?.role ?? null)} />
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5E5C55]">
              <span>One shot every {secs(total / recipe.shots.length)} on average</span>
              {roles.map((role) => (
                <span key={role} className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: ROLE_COLOR[role] }} /> {roleName(role)}
                </span>
              ))}
            </p>
          </div>
        )}

        {recipe.missing.length > 0 && (
          <ul className="space-y-1 rounded-md bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
            {recipe.missing.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}

        {recipe.status !== "working" && (
          <div className="flex flex-wrap items-end gap-2">
            <label className={`${LABEL} w-44`}>
              AI model
              <EngineSelect readers={readers} value={engine} onChange={setEngine} none="None" linkOnly={!recipe.source.file} />
            </label>
            <label className={`${LABEL} w-44`}>
              Score it for
              <PurposeSelect value={purpose} onChange={setPurpose} />
            </label>
            {r && (
              <button type="button" disabled={engine === "none"} onClick={() => void send({ action: "score", recipe: recipe.id, engine, purpose })} className={BUTTON}>
                {recipe.review ? "Score again" : "Score it"}
              </button>
            )}
            <button type="button" disabled={engine === "none"} onClick={() => void send({ action: "look", recipe: recipe.id, engine, purpose })} className={BUTTON}>
              <RefreshCw className="h-3 w-3" /> {r ? "Look again" : "Look at this video"}
            </button>
          </div>
        )}
      </section>

      {recipe.review && <ScoreCard review={recipe.review} shots={recipe.shots} />}

      {r && (
        <section className={`${CARD} space-y-4`}>
          <h3 className="font-editorial text-lg text-[#161614]">How it works</h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label="What happens" value={r.summary} />
            <Fact label="First two seconds" value={[r.hook, r.hookWhy].filter(Boolean).join(" ")} />
            <Fact label="Order" value={r.structure} />
            <Fact label="On-screen text" value={r.captions} />
            <Fact label="Music" value={r.music} />
            <Fact label="Voice" value={r.voice} />
          </dl>
          <div className="space-y-2">
            <h4 className="text-[11px] font-semibold text-[#5E5C55]">How it was probably made</h4>
            <ul className="space-y-1.5 text-xs leading-relaxed text-[#161614]">
              {r.madeWithAi && (
                <li>
                  <span className="font-semibold">{{ yes: "Looks AI-made", partly: "Partly AI-made", no: "Doesn't look AI-made", unsure: "Can't tell if it is AI-made" }[r.madeWithAi.verdict]}.</span>{" "}
                  {r.madeWithAi.reason}
                </li>
              )}
              {r.method.map((x, i) => (
                <li key={i}>
                  <span className="font-semibold">{TECHNIQUE[x.technique]}</span> ({x.confidence} confidence). {x.reason}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-[#5E5C55]">These are judgements by {r.engine === "gemini" ? "Gemini" : "Claude"}. A picture rarely proves which AI tool was used.</p>
          </div>
        </section>
      )}

      {recipe.shots.length > 0 && recipe.status !== "working" && (
        <OurVersions key={recipe.id} recipe={recipe} projectId={projectId} readers={readers} send={send} onNavigateStage={onNavigateStage} />
      )}

      {recipe.shots.length > 0 && (
        <section className={CARD}>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
            <h3 className="font-editorial text-lg text-[#161614]">Shots</h3>
            {recipe.status === "ready" && <SaveTemplate recipe={recipe} send={send} />}
          </div>
          <Shots recipe={recipe} />
        </section>
      )}
    </div>
  );
}

function AddVideo({ api, readers, onAdded, onOpenSettings }: { api: string; readers: ReaderEngine[]; onAdded: (id: string) => void; onOpenSettings: () => void }) {
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [engine, setEngine] = useState(firstReady(readers));
  const [purpose, setPurpose] = useState<Purpose>("views");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const chosen = readers.find((r) => r.id === engine);
  const gemini = readers.find((r) => r.id === "gemini");
  const submit = async () => {
    setBusy(true);
    setError(null);
    const form = new FormData();
    if (link.trim()) form.set("link", link.trim());
    if (file) form.set("file", file);
    form.set("engine", engine);
    form.set("purpose", purpose);
    const res = await fetch(api, { method: "POST", body: form }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { recipe?: string; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !data?.recipe) return setError(data?.error || "The video could not be added. Try again.");
    setLink("");
    setFile(null);
    if (picker.current) picker.current.value = "";
    onAdded(data.recipe);
  };
  return (
    <form
      className={`${CARD} space-y-3`}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2 className="text-sm font-semibold text-[#161614]">Add a video</h2>
      <label className={LABEL}>
        Link
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="YouTube link" className={`${FIELD} mt-1 font-normal`} />
      </label>
      <label className={LABEL}>
        File, up to 5 minutes
        <span className={`${BUTTON} mt-1 w-full cursor-pointer focus-within:border-[#161614]`}>
          <Upload className="h-3 w-3 shrink-0" /> <span className="truncate">{file?.name ?? "Choose a video"}</span>
          <input ref={picker} type="file" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sr-only" />
        </span>
      </label>
      <p className="text-[11px] leading-relaxed text-[#5E5C55]">
        For TikTok, Instagram and Facebook, add the file and paste its link too. Files stay on this computer, apart from what the AI model needs to see.
      </p>
      <label className={LABEL}>
        Who looks at it
        <EngineSelect readers={readers} value={engine} onChange={setEngine} none="Nobody, measure only" />
      </label>
      <p className="text-[11px] leading-relaxed text-[#5E5C55]">{chosen?.detail ?? "Cuts, tempo and loudness are measured on this computer."}</p>
      <label className={LABEL}>
        Score it for
        <PurposeSelect value={purpose} onChange={setPurpose} />
      </label>
      {gemini && !gemini.ready && (
        <button type="button" onClick={onOpenSettings} className="block text-left text-[11px] font-semibold text-[#C84B31] underline">
          Add a Gemini key to watch links and hear sound
        </button>
      )}
      {error && <p className="text-xs text-[#9E2A1C]">{error}</p>}
      <button type="submit" disabled={busy || (!file && !link.trim())} className={`${PRIMARY} w-full`}>
        {busy && <Loader2 className="h-3 w-3 animate-spin" />} Take it apart
      </button>
    </form>
  );
}

const TABS = { videos: "Videos", channels: "Channels", templates: "Templates", ads: "AI ads" };

export function TrendLabStage({ projectId, onNavigateStage, onOpenSettings }: Props) {
  const api = `/api/projects/${projectId}/trend-lab`;
  const [state, setState] = useState<{ recipes: Recipe[]; templates: TemplateView[]; readers: ReaderEngine[] } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<keyof typeof TABS>("videos");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(api, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setState(await res.json());
    } catch {
      setError("The Trend Lab could not be loaded.");
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const working = Boolean(state && [...state.recipes, ...state.templates].some((r) => r.status === "working" || r.ours.some((o) => o.status === "working")));
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 2000);
    return () => clearInterval(timer);
  }, [working, load]);

  const send: Send = async (body) => {
    setError(null);
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: string; recipe?: string } | null;
    if (!res?.ok) setError(data?.error || "That did not work. Try again.");
    if (data?.recipe) setOpenId(data.recipe);
    await load();
    return { ok: Boolean(res?.ok), recipe: data?.recipe };
  };

  if (!state) {
    return <p className="p-6 text-sm text-[#5E5C55]">{error ?? "Opening the Trend Lab"}</p>;
  }
  const recipe = state.recipes.find((r) => r.id === openId) ?? state.recipes[0];
  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-editorial text-2xl text-[#161614]">Trend Lab</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5E5C55]">Take a video apart, score it, see what to improve, and make our own with the same rhythm.</p>
        <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Part of the Trend Lab">
          {(Object.keys(TABS) as Array<keyof typeof TABS>).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                void load();
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === t ? "bg-[#EFECE6] text-[#161614]" : "text-[#5E5C55] hover:text-[#161614]"}`}
            >
              {TABS[t]}
            </button>
          ))}
        </div>
      </header>
      {error && (
        <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
          {error}
        </p>
      )}
      {tab === "ads" && (
        <TrendAds
          projectId={projectId}
          readers={state.readers}
          recipes={state.recipes}
          templates={state.templates}
          onOpenFilm={(film) => {
            localStorage.setItem(`movietime_shot_lab_${projectId}`, film);
            onNavigateStage("shot_lab");
          }}
          onOpenRecipe={(id) => {
            setOpenId(id);
            setTab("videos");
            void load();
          }}
        />
      )}
      {tab === "channels" && (
        <TrendChannels
          projectId={projectId}
          readers={state.readers}
          onStudied={(id) => {
            setOpenId(id);
            setTab("videos");
            void load();
          }}
        />
      )}
      {tab === "templates" && <Templates templates={state.templates} projectId={projectId} readers={state.readers} send={send} onNavigateStage={onNavigateStage} />}
      <div className={`grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] ${tab === "videos" ? "" : "hidden"}`}>
        <div className="space-y-4">
          <AddVideo
            key={firstReady(state.readers)}
            api={api}
            readers={state.readers}
            onOpenSettings={onOpenSettings}
            onAdded={(id) => {
              setOpenId(id);
              void load();
            }}
          />
          {state.recipes.length > 0 && (
            <nav aria-label="Studied videos" className={`${CARD} space-y-1`}>
              <h2 className="mb-2 text-sm font-semibold text-[#161614]">Studied videos</h2>
              {state.recipes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-current={r.id === recipe?.id}
                  onClick={() => setOpenId(r.id)}
                  className={`block w-full rounded-md px-2 py-1.5 text-left text-xs ${r.id === recipe?.id ? "bg-[#EFECE6] text-[#161614]" : "text-[#5E5C55] hover:bg-[#F6F5F1]"}`}
                >
                  <span className="block truncate font-semibold">{r.title}</span>
                  <span>{r.status === "working" ? r.step : r.status === "failed" ? "Did not finish" : `${r.shots.length} ${r.shots.length === 1 ? "shot" : "shots"}, ${secs(lengthOf(r.shots))}${r.review ? `, score ${totalScore(r.review.parts) ?? "–"}` : ""}`}</span>
                </button>
              ))}
            </nav>
          )}
        </div>
        {recipe ? (
          <RecipeView key={recipe.id} recipe={recipe} projectId={projectId} readers={state.readers} send={send} onNavigateStage={onNavigateStage} />
        ) : (
          <div className={`${CARD} py-16 text-center`}>
            <p className="text-sm font-semibold text-[#161614]">No videos studied yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#5E5C55]">Add a short video that caught your eye. You get its cuts, tempo and shots, and how each one was probably made.</p>
          </div>
        )}
      </div>
    </div>
  );
}
