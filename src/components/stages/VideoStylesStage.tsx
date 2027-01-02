"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Download, Loader2, Play, Square, Trash2 } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type { StyleVideo } from "@/lib/style-videos";
import type { StudioStage } from "@/lib/types";
import type { StylePack, VideoStyle } from "@/lib/video-styles";
import { BUTTON, CARD, FIELD, LABEL, PRIMARY } from "./TrendLabParts";

type Pack = Omit<StylePack, "skill" | "skip" | "lock" | "npm"> & { state: "ready" | "downloading" | "missing"; error: string | null };
interface State {
  packs: Pack[];
  videos: StyleVideo[];
  claude: boolean;
}
type Send = (body: Record<string, unknown>) => Promise<Record<string, string | null> | null>;

const KINDS: Record<VideoStyle["kind"], string> = {
  code: "Drawn in code",
  art: "Drawn in code, simpler than the sample",
  clips: "Made with video models in the Shot Lab",
};
const PAGE = 24;

const previewUrl = (pack: Pack, style: VideoStyle) => style.preview && `https://raw.githubusercontent.com/${pack.repo}/${pack.commit}/${style.preview}`;

function VideoCard({ video, packs, send, onNavigateStage }: { video: StyleVideo; packs: Pack[]; send: Send; onNavigateStage: (stage: StudioStage) => void }) {
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const style = packs.find((p) => p.id === video.pack)?.styles.find((s) => s.id === video.style);
  const clips = style?.kind === "clips";
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    const done = await send({ ...body, video: video.id });
    setBusy(false);
    return done;
  };
  const shown = video.film ?? video.preview;
  const working = video.status === "working";
  return (
    <section className={`${CARD} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-editorial text-lg text-[#161614]">{video.title}</h3>
          <p className="text-xs text-[#5E5C55]">
            {[style?.name, video.ratio, video.madeSeconds ? `${Math.round(video.madeSeconds)} s` : `about ${video.seconds} s`, video.language].filter(Boolean).join(", ")}
          </p>
        </div>
        {working ? (
          <button type="button" disabled={busy} onClick={() => void act({ action: "stop" })} className={BUTTON}>
            <Square className="h-3 w-3" /> Stop
          </button>
        ) : (
          <button type="button" disabled={busy} onBlur={() => setSure(false)} onClick={() => (sure ? void act({ action: "delete" }) : setSure(true))} className={BUTTON}>
            <Trash2 className="h-3 w-3" /> {sure ? "Delete for good?" : "Delete"}
          </button>
        )}
      </div>
      {working && (
        <p role="status" className="flex items-start gap-2 text-xs text-[#161614]">
          <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-[#C84B31]" />
          <span className="min-w-0 break-words">
            {video.stage === "film" ? "Making the whole video." : "Writing the plan."} {video.step}
          </span>
        </p>
      )}
      {video.status === "failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 break-words text-xs text-[#9E2A1C]">{video.error}</p>
          <button type="button" disabled={busy} onClick={() => void act({ action: "retry" })} className={BUTTON}>
            Try again
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-start gap-4">
        {shown && (
          <figure className="space-y-1">
            <video key={shown} src={mediaUrl(shown)} controls playsInline preload="metadata" className={`rounded-md bg-black ${video.ratio === "9:16" ? "w-48" : "w-full max-w-sm"}`} />
            <figcaption className="text-[11px] text-[#5E5C55]">{video.film ? "The whole video" : "Preview of the opening"}</figcaption>
          </figure>
        )}
        {video.plan && (
          <div className="min-w-[14rem] flex-1 space-y-2 text-xs leading-relaxed text-[#161614]">
            <p>{video.plan.summary}</p>
            {(video.plan.limits?.length ?? 0) > 0 && <p className="text-[#9E2A1C]">Differs from the style: {video.plan.limits!.join(" ")}</p>}
            <details>
              <summary className="cursor-pointer font-semibold">
                {video.plan.scenes.length} {video.plan.scenes.length === 1 ? "scene" : "scenes"}
              </summary>
              <ol className="mt-1 divide-y divide-[#EFECE6]">
                {video.plan.scenes.map((s, i) => (
                  <li key={i} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 py-1.5">
                    <span className="tabular-nums text-[#5E5C55]">{s.seconds} s</span>
                    <span>
                      {s.picture}
                      {s.words && <span className="block text-[#5E5C55]">“{s.words}”</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </details>
            {(video.plan.sources?.length ?? 0) > 0 && (
              <details>
                <summary className="cursor-pointer font-semibold">Sources</summary>
                <ul className="mt-1 space-y-0.5 break-all text-[#5E5C55]">
                  {video.plan.sources!.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>
      {(video.status === "review" || video.status === "done") && (
        <div className="flex flex-wrap items-end gap-2 border-t border-[#EFECE6] pt-3">
          {video.status === "review" && (
            <button type="button" disabled={busy} onClick={() => void act({ action: "approve" })} className={PRIMARY}>
              <Check className="h-3 w-3" /> {clips ? "Send to the Shot Lab" : "Make the whole video"}
            </button>
          )}
          {video.film && (
            <>
              <a href={mediaUrl(video.film)} download={`${video.title}.mp4`} className={BUTTON}>
                <Download className="h-3 w-3" /> Save
              </a>
              <button type="button" disabled={busy} onClick={() => void act({ action: "score" }).then((ok) => ok && onNavigateStage("trend_lab"))} className={BUTTON}>
                Score it in the Trend Lab
              </button>
            </>
          )}
          {video.lab && (
            <button type="button" onClick={() => onNavigateStage("shot_lab")} className={BUTTON}>
              Open in Shot Lab
            </button>
          )}
          {!video.lab && (
            <form
              className="flex min-w-[14rem] flex-1 items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void act({ action: "change", note }).then((ok) => ok && setNote(""));
              }}
            >
              <label className={`${LABEL} min-w-0 flex-1`}>
                What should change
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className={`${FIELD} mt-1 font-normal`} />
              </label>
              <button type="submit" disabled={busy || !note.trim()} className={BUTTON}>
                Change it
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

function Brief({ pack, style, ready, send }: { pack: Pack; style: VideoStyle; ready: boolean; send: Send }) {
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [ratio, setRatio] = useState("9:16");
  const [seconds, setSeconds] = useState(30);
  const [language, setLanguage] = useState("English");
  const [busy, setBusy] = useState(false);
  const picture = previewUrl(pack, style);
  return (
    <section className={`${CARD} space-y-3`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && <img src={picture} alt={`Sample of ${style.name}`} className="max-h-56 w-full rounded-md bg-[#EFECE6] object-contain" />}
      <div>
        <h2 className="font-editorial text-lg text-[#161614]">{style.name}</h2>
        <p className="text-xs leading-relaxed text-[#5E5C55]">{style.about}</p>
        <p className="mt-1 text-[11px] text-[#5E5C55]">
          {KINDS[style.kind]}. From{" "}
          <a href={`https://github.com/${pack.repo}/tree/${pack.commit}`} target="_blank" rel="noreferrer" className="text-[#C84B31] underline">
            {pack.name}
          </a>{" "}
          ({pack.licence} licence).
        </p>
      </div>
      {pack.state !== "ready" ? (
        <div className="space-y-2">
          <p className="text-[11px] leading-relaxed text-[#5E5C55]">This pack has to be downloaded from GitHub once, about {pack.megabytes} MB. It then works for all its {pack.styles.length} styles.</p>
          {pack.error && <p className="break-words text-xs text-[#9E2A1C]">{pack.error}</p>}
          <button type="button" disabled={pack.state === "downloading"} onClick={() => void send({ action: "install", pack: pack.id })} className={`${PRIMARY} w-full`}>
            {pack.state === "downloading" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />} {pack.state === "downloading" ? "Downloading" : "Download the pack"}
          </button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const done = await send({ action: "add", pack: pack.id, style: style.id, title, topic, ratio, seconds, language });
            setBusy(false);
            if (done) {
              document.getElementById("style-videos")?.scrollIntoView({ behavior: "smooth", block: "start" });
              setTitle("");
              setTopic("");
            }
          }}
        >
          <label className={LABEL}>
            Name
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={`${FIELD} mt-1 font-normal`} />
          </label>
          <label className={LABEL}>
            What it is about, or the full script
            <textarea value={topic} onChange={(e) => setTopic(e.target.value)} rows={4} maxLength={6000} className={`${FIELD} mt-1 font-normal`} />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className={LABEL}>
              Shape
              <select value={ratio} onChange={(e) => setRatio(e.target.value)} className={`${FIELD} mt-1 font-normal`}>
                <option value="9:16">Vertical</option>
                <option value="16:9">Wide</option>
              </select>
            </label>
            <label className={LABEL}>
              Seconds
              <input type="number" min={10} max={600} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className={`${FIELD} mt-1 font-normal`} />
            </label>
            <label className={LABEL}>
              Language
              <input value={language} onChange={(e) => setLanguage(e.target.value)} maxLength={40} className={`${FIELD} mt-1 font-normal`} />
            </label>
          </div>
          <button type="submit" disabled={!ready || busy || !title.trim() || !topic.trim()} className={`${PRIMARY} w-full`}>
            <Play className="h-3 w-3" /> {style.kind === "clips" ? "Write the plan" : "Write the plan and a preview"}
          </button>
          <p className="text-[11px] leading-relaxed text-[#5E5C55]">
            Claude does the work on your Claude plan, and a whole video can use a large part of it. You see the plan{style.kind === "clips" ? "" : " and a preview"} before the rest is made.
          </p>
        </form>
      )}
    </section>
  );
}

export function VideoStylesStage({ projectId, onNavigateStage }: { projectId: string; onNavigateStage: (stage: StudioStage) => void }) {
  const api = `/api/projects/${projectId}/style-videos`;
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState("Stickman");
  const [search, setSearch] = useState("");
  const [count, setCount] = useState(PAGE);
  const [picked, setPicked] = useState("stickman/B14");

  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setState((await res.json()) as State);
    else setError("The video styles could not be loaded.");
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);
  const busy = Boolean(state && (state.videos.some((v) => v.status === "working") || state.packs.some((p) => p.state === "downloading")));
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 2500);
    return () => clearInterval(timer);
  }, [busy, load]);

  const send: Send = async (body) => {
    setError(null);
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as Record<string, string | null> | null;
    if (!res?.ok) setError(data?.error || "That did not work. Try again.");
    await load();
    return res?.ok ? (data ?? {}) : null;
  };

  const all = useMemo(() => (state?.packs ?? []).flatMap((pack) => pack.styles.map((style) => ({ pack, style, key: `${pack.id}/${style.id}` }))), [state]);
  const groups = useMemo(() => [...new Set(all.map((x) => x.style.group))], [all]);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = all.filter((x) => (words.length > 0 ? words.every((w) => `${x.style.name} ${x.style.about} ${x.style.group} ${x.style.id}`.toLowerCase().includes(w)) : x.style.group === group));
  const open = all.find((x) => x.key === picked) ?? all[0];

  if (!state || !open) return <p className="p-6 text-sm text-[#5E5C55]">{error ?? "Opening the video styles"}</p>;
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-editorial text-2xl text-[#161614]">Video Styles</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5E5C55]">Choose a look, say what the video is about, and see a plan before it is made.</p>
      </header>
      {!state.claude && (
        <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
          The Claude command-line tool is not installed on this computer. The styles need it to make a video.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
          {error}
        </p>
      )}
      {state.videos.length > 0 && (
        <div className="space-y-4">
          <h2 id="style-videos" className="text-sm font-semibold text-[#161614]">
            Your videos
          </h2>
          {state.videos.map((v) => (
            <VideoCard key={v.id} video={v} packs={state.packs} send={send} onNavigateStage={onNavigateStage} />
          ))}
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-3 max-lg:order-2">
          <div className="flex flex-wrap gap-3">
            <label className={`${LABEL} w-64 max-w-full`}>
              Kind
              <select
                value={group}
                onChange={(e) => {
                  setGroup(e.target.value);
                  setSearch("");
                  setCount(PAGE);
                }}
                className={`${FIELD} mt-1 font-normal`}
              >
                {groups.map((x) => (
                  <option key={x} value={x}>
                    {x} ({all.filter((s) => s.style.group === x).length})
                  </option>
                ))}
              </select>
            </label>
            <label className={`${LABEL} min-w-[12rem] flex-1`}>
              Search all {all.length} styles
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCount(PAGE);
                }}
                className={`${FIELD} mt-1 font-normal`}
              />
            </label>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {found.slice(0, count).map(({ pack, style, key }) => {
              const picture = previewUrl(pack, style);
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={key === open.key}
                    onClick={() => setPicked(key)}
                    className={`flex h-full w-full flex-col overflow-hidden rounded-lg border bg-white text-left ${key === open.key ? "border-[#C84B31]" : "border-[#E5E2DA] hover:border-[#161614]"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {picture ? <img src={picture} alt="" loading="lazy" className="aspect-video w-full bg-[#EFECE6] object-cover" /> : <span className="block aspect-video bg-[#EFECE6]" />}
                    <span className="block p-2">
                      <span className="block text-xs font-semibold text-[#161614]">{style.name}</span>
                      <span className="line-clamp-2 text-[11px] leading-snug text-[#5E5C55]">{style.about}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {found.length === 0 && <p className="text-xs text-[#5E5C55]">No style matches that.</p>}
          {found.length > count && (
            <button type="button" onClick={() => setCount(count + PAGE)} className={BUTTON}>
              Show more
            </button>
          )}
          <p className="text-[11px] text-[#5E5C55]">The samples load from GitHub.</p>
        </div>
        <div className="lg:sticky lg:top-4">
          <Brief key={open.pack.id} pack={open.pack} style={open.style} ready={state.claude} send={send} />
        </div>
      </div>
    </div>
  );
}
